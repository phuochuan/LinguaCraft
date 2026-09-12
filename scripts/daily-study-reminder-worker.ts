import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

const prisma = new PrismaClient();
const POLL_INTERVAL_MS = 30_000;
const runOnce = process.argv.includes("--once");
let stopping = false;

function localClock(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function messaging() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) return null;
  const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  return getMessaging(app);
}

async function deliver(userId: string) {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: { token: true },
  });
  if (subscriptions.length === 0) return 0;

  const client = messaging();
  if (!client) return 0;
  const response = await client.sendEachForMulticast({
    tokens: subscriptions.map(({ token }) => token),
    notification: {
      title: "Đến giờ tự học rồi! 📚",
      body: "Dành một ít thời gian cho tiếng Trung hôm nay nhé.",
    },
    data: { link: "/home/student" },
    webpush: { fcmOptions: { link: "/home/student" } },
  });
  const invalidTokens = response.responses.flatMap((result, index) => {
    const code = result.error?.code;
    return code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token"
      ? [subscriptions[index].token]
      : [];
  });
  if (invalidTokens.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { token: { in: invalidTokens } } });
  }
  return response.successCount;
}

async function tick() {
  const now = new Date();
  const reminders = await prisma.dailyStudyReminder.findMany({
    where: { enabled: true, user: { enabled: true, role: "student" } },
    select: { id: true, userId: true, time: true, timezone: true, lastSentOn: true },
  });

  for (const reminder of reminders) {
    try {
      const clock = localClock(now, reminder.timezone);
      if (runOnce) {
        console.log(JSON.stringify({
          event: "daily_study_reminder_check",
          reminderId: reminder.id,
          scheduledTime: reminder.time,
          localDate: clock.date,
          localTime: clock.time,
          lastSentOn: reminder.lastSentOn,
        }));
      }
      if (clock.time < reminder.time || reminder.lastSentOn === clock.date) continue;

      const claimed = await prisma.dailyStudyReminder.updateMany({
        where: {
          id: reminder.id,
          enabled: true,
          OR: [{ lastSentOn: null }, { lastSentOn: { not: clock.date } }],
        },
        data: { lastSentOn: clock.date },
      });
      if (claimed.count === 0) continue;

      await prisma.notification.create({
        data: {
          userId: reminder.userId,
          type: "STUDY_REMINDER",
          title: "Đến giờ tự học rồi! 📚",
          body: "Dành một ít thời gian cho tiếng Trung hôm nay nhé.",
          link: "/home/student",
        },
      });
      const sent = await deliver(reminder.userId);
      console.log(JSON.stringify({ event: "daily_study_reminder_sent", userId: reminder.userId, sent }));
    } catch (error) {
      console.error(JSON.stringify({ event: "daily_study_reminder_failed", reminderId: reminder.id, error: String(error) }));
    }
  }
}

async function run() {
  console.log(JSON.stringify({ event: "daily_study_reminder_worker_started" }));
  while (!stopping) {
    const startedAt = Date.now();
    await tick().catch((error) => console.error(JSON.stringify({ event: "daily_study_reminder_tick_failed", error: String(error) })));
    if (runOnce) break;
    const waitMs = Math.max(1_000, POLL_INTERVAL_MS - (Date.now() - startedAt));
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

async function shutdown() {
  stopping = true;
  await prisma.$disconnect();
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

void run().finally(() => prisma.$disconnect());
