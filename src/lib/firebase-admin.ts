import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { prisma } from "@/lib/prisma";

function getFirebaseAdminApp() {
  if (getApps().length > 0) return getApps()[0];
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) return null;
  return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}

export async function sendPushNotification(input: {
  userId: string;
  title: string;
  body: string;
  link?: string | null;
}) {
  const app = getFirebaseAdminApp();
  if (!app) return { sent: 0, skipped: true };

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: input.userId },
    select: { token: true },
  });
  if (subscriptions.length === 0) return { sent: 0, skipped: false };

  const response = await getMessaging(app).sendEachForMulticast({
    tokens: subscriptions.map(({ token }) => token),
    notification: { title: input.title, body: input.body },
    data: { link: input.link ?? "/home/student" },
    webpush: { fcmOptions: { link: input.link ?? "/home/student" } },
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
  return { sent: response.successCount, skipped: false };
}
