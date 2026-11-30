ALTER TABLE "tenants" ADD COLUMN "teachingLanguages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
