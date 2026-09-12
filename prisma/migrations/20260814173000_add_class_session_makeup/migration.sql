ALTER TABLE "class_sessions"
ADD COLUMN "makeupForSessionId" TEXT;

CREATE UNIQUE INDEX "class_sessions_makeupForSessionId_key"
ON "class_sessions"("makeupForSessionId");

CREATE INDEX "class_sessions_classId_date_idx"
ON "class_sessions"("classId", "date");

CREATE INDEX "class_sessions_scheduleId_date_idx"
ON "class_sessions"("scheduleId", "date");

ALTER TABLE "class_sessions"
ADD CONSTRAINT "class_sessions_makeupForSessionId_fkey"
FOREIGN KEY ("makeupForSessionId") REFERENCES "class_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
