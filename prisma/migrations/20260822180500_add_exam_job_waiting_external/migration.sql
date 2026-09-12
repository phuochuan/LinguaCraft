-- Deepgram processes long source audio asynchronously and resumes the same job
-- after its authenticated callback has been persisted.
ALTER TYPE "ExamJobStatus" ADD VALUE IF NOT EXISTS 'WAITING_EXTERNAL' AFTER 'RUNNING';
