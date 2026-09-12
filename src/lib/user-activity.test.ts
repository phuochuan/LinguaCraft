import assert from "node:assert/strict";
import { describeUserArea, groupActivityPeriods, isAllowedActivityPath } from "./user-activity";

function run() {
  assert.equal(isAllowedActivityPath("/home/student/quiz", "student"), true);
  assert.equal(isAllowedActivityPath("/admin/accounts", "student"), false);
  assert.equal(isAllowedActivityPath("/admin/accounts", "teacher"), true);
  assert.equal(isAllowedActivityPath("/home/student", "teacher"), false);

  assert.equal(describeUserArea("/home/student/quiz/session-1/review", "student"), "Đang xem kết quả Quiz");
  assert.equal(describeUserArea("/home/student/mock-exam/attempts/attempt-1", "student"), "Đang làm đề HSK");
  assert.equal(describeUserArea("/admin/user-sessions", "teacher"), "Theo dõi hoạt động user");
  assert.equal(describeUserArea("/admin/feedback", "teacher"), "Phản hồi học viên");
  assert.equal(describeUserArea("/home/student/hanzi-writing", "student"), "Luyện viết chữ Hán");

  const periods = groupActivityPeriods([
    { id: "new", startedAt: "2026-09-01T03:30:01.000Z", lastSeenAt: "2026-09-01T03:35:00.000Z" },
    { id: "first", startedAt: "2026-09-01T03:00:00.000Z", lastSeenAt: "2026-09-01T03:05:00.000Z" },
    { id: "same-period", startedAt: "2026-09-01T03:14:59.000Z", lastSeenAt: "2026-09-01T03:20:00.000Z" },
  ]);
  assert.equal(periods.length, 2);
  assert.deepEqual(periods[0].activities.map((item) => item.id), ["new"]);
  assert.deepEqual(periods[1].activities.map((item) => item.id), ["first", "same-period"]);
  assert.equal(periods[1].durationSeconds, 20 * 60);

  console.log("user activity tests passed");
}

run();
