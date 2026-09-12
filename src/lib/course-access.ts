export type LessonAccessStatus = "completed" | "in_progress" | "available" | "locked";

export type OrderedLesson = {
  id: string;
};

export type ProgressLike = {
  completed: boolean;
};

export function buildLessonStatusMap(
  lessons: OrderedLesson[],
  progressMap: Map<string, ProgressLike>,
  taughtLessonIds?: Set<string>
) {
  const statuses = new Map<string, LessonAccessStatus>();
  let prevCompleted = true;

  for (const lesson of lessons) {
    const progress = progressMap.get(lesson.id);
    const isTaught = !taughtLessonIds || taughtLessonIds.has(lesson.id);
    let status: LessonAccessStatus;

    if (!isTaught) {
      status = "locked";
      prevCompleted = false;
    } else if (progress?.completed) {
      status = "completed";
      prevCompleted = true;
    } else if (progress) {
      status = "in_progress";
      prevCompleted = false;
    } else if (prevCompleted) {
      status = "available";
      prevCompleted = false;
    } else {
      status = "locked";
      prevCompleted = false;
    }

    statuses.set(lesson.id, status);
  }

  return statuses;
}

export function getContinueLessonId(
  lessons: OrderedLesson[],
  statuses: Map<string, LessonAccessStatus>
) {
  const inProgress = lessons.find((lesson) => statuses.get(lesson.id) === "in_progress");
  if (inProgress) return inProgress.id;

  const available = lessons.find((lesson) => statuses.get(lesson.id) === "available");
  return available?.id ?? null;
}
