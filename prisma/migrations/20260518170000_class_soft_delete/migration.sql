ALTER TABLE "classes"
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "classes_isActive_idx" ON "classes"("isActive");
