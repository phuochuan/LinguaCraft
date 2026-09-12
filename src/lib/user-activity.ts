export type TrackedUserRole = "student" | "teacher";

export const ACTIVITY_PERIOD_GAP_MS = 10 * 60 * 1000;

export type ActivityPeriodItem = {
  id: string;
  startedAt: string | Date;
  lastSeenAt: string | Date;
};

export type ActivityPeriod<T extends ActivityPeriodItem> = {
  startedAt: string;
  lastSeenAt: string;
  durationSeconds: number;
  activities: T[];
};

export function groupActivityPeriods<T extends ActivityPeriodItem>(items: T[]): ActivityPeriod<T>[] {
  const sorted = [...items].sort(
    (left, right) => new Date(left.startedAt).getTime() - new Date(right.startedAt).getTime()
  );
  const periods: ActivityPeriod<T>[] = [];

  for (const item of sorted) {
    const startedAtMs = new Date(item.startedAt).getTime();
    const lastSeenAtMs = Math.max(startedAtMs, new Date(item.lastSeenAt).getTime());
    const current = periods.at(-1);
    const currentEndMs = current ? new Date(current.lastSeenAt).getTime() : 0;

    if (!current || startedAtMs - currentEndMs > ACTIVITY_PERIOD_GAP_MS) {
      periods.push({
        startedAt: new Date(startedAtMs).toISOString(),
        lastSeenAt: new Date(lastSeenAtMs).toISOString(),
        durationSeconds: Math.max(0, Math.round((lastSeenAtMs - startedAtMs) / 1000)),
        activities: [item],
      });
      continue;
    }

    const periodEndMs = Math.max(currentEndMs, lastSeenAtMs);
    current.lastSeenAt = new Date(periodEndMs).toISOString();
    current.durationSeconds = Math.max(
      0,
      Math.round((periodEndMs - new Date(current.startedAt).getTime()) / 1000)
    );
    current.activities.push(item);
  }

  return periods.reverse();
}

export function isAllowedActivityPath(pathname: string, role: TrackedUserRole) {
  if (role === "student") return pathname.startsWith("/home/student");
  return pathname === "/admin"
    || pathname.startsWith("/admin/")
    || pathname === "/home/teacher"
    || pathname.startsWith("/home/teacher/");
}

export function describeUserArea(pathname: string, role: TrackedUserRole) {
  if (role === "teacher") {
    if (pathname.startsWith("/admin/user-sessions")) return "Theo dõi hoạt động user";
    if (pathname.startsWith("/admin/accounts")) return "Quản lý tài khoản";
    if (pathname.startsWith("/admin/classes")) return "Quản lý lớp học";
    if (pathname.startsWith("/admin/content/courses")) return "Quản lý khóa học";
    if (pathname.startsWith("/admin/content/vocabulary")) return "Quản lý từ vựng";
    if (pathname.startsWith("/admin/assignments")) return "Quản lý bài tập";
    if (pathname.startsWith("/admin/ai-questions")) return "Quản lý câu hỏi AI";
    if (pathname.startsWith("/admin/questions")) return "Thư viện câu hỏi";
    if (pathname.startsWith("/admin/exams")) return "Quản lý đề thi";
    if (pathname.startsWith("/admin/feedback")) return "Phản hồi học viên";
    if (pathname.startsWith("/admin/notifications")) return "Quản lý thông báo";
    if (pathname.startsWith("/admin/stt-test")) return "Thử nghiệm STT";
    if (pathname.startsWith("/admin/settings")) return "Cài đặt quản trị";
    if (pathname.startsWith("/home/teacher")) return "Trang giáo viên";
    return "Tổng quan quản trị";
  }

  if (/^\/home\/student\/flashcard\/[^/]+/.test(pathname)) return "Đang học Flashcard";
  if (pathname === "/home/student/flashcard") return "Flashcard";
  if (/^\/home\/student\/quiz\/[^/]+\/review/.test(pathname)) return "Đang xem kết quả Quiz";
  if (/^\/home\/student\/quiz\/[^/]+/.test(pathname)) return "Đang làm Quiz";
  if (pathname === "/home/student/quiz") return "Quiz";
  if (/^\/home\/student\/ai-quiz\/[^/]+\/review/.test(pathname)) return "Đang xem kết quả AI Quiz";
  if (/^\/home\/student\/ai-quiz\/[^/]+/.test(pathname)) return "Đang làm AI Quiz";
  if (pathname === "/home/student/ai-quiz") return "AI Quiz";
  if (/^\/home\/student\/mock-exam\/attempts\/[^/]+/.test(pathname)) return "Đang làm đề HSK";
  if (/^\/home\/student\/mock-exam\/[^/]+/.test(pathname)) return "Đang xem đề HSK";
  if (pathname === "/home/student/mock-exam") return "Luyện đề";
  if (/^\/home\/student\/lessons\/[^/]+/.test(pathname)) return "Đang học bài";
  if (pathname.startsWith("/home/student/hanzi-writing")) return "Luyện viết chữ Hán";
  if (/^\/home\/student\/assignments\/[^/]+/.test(pathname)) return "Đang xem bài tập";
  if (pathname === "/home/student/assignments") return "Bài tập";
  if (/^\/home\/student\/courses\/[^/]+/.test(pathname)) return "Đang xem khóa học";
  if (pathname === "/home/student/courses") return "Khóa học";
  if (pathname === "/home/student/schedule") return "Lịch học";
  if (pathname === "/home/student/settings") return "Cài đặt";
  return "Bảng điều khiển";
}
