CREATE TABLE "class_supplementary_courses" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_supplementary_courses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_supplementary_courses_classId_courseId_key"
ON "class_supplementary_courses"("classId", "courseId");

CREATE INDEX "class_supplementary_courses_courseId_idx"
ON "class_supplementary_courses"("courseId");

ALTER TABLE "class_supplementary_courses"
ADD CONSTRAINT "class_supplementary_courses_classId_fkey"
FOREIGN KEY ("classId") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "class_supplementary_courses"
ADD CONSTRAINT "class_supplementary_courses_courseId_fkey"
FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
