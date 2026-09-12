CREATE TABLE "student_feedback" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "subject" TEXT,
  "content" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'NEW',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "student_feedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "student_feedback_userId_createdAt_idx"
ON "student_feedback"("userId", "createdAt");

CREATE INDEX "student_feedback_status_createdAt_idx"
ON "student_feedback"("status", "createdAt");

ALTER TABLE "student_feedback"
ADD CONSTRAINT "student_feedback_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
