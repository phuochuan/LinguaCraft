import { requireTeacher } from "@/lib/admin-auth";
import { getVocabularyImportJobForTeacher, toVocabularyImportJobEvent } from "@/lib/vocabulary-import/job-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const encoder = new TextEncoder();
const POLL_INTERVAL_MS = 1_000;
const HEARTBEAT_INTERVAL_MS = 15_000;

function event(name: string, data: unknown, id?: string) {
  return encoder.encode(`${id ? `id: ${id}\n` : ""}event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;
  const initialJob = await getVocabularyImportJobForTeacher(jobId, teacher.id);
  if (!initialJob) return Response.json({ error: "Job không tồn tại hoặc đã hết hạn" }, { status: 404 });

  let active = true;
  let lastVersion = "";
  let lastHeartbeatAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const poll = async () => {
        if (!active) return;
        try {
          const job = await getVocabularyImportJobForTeacher(jobId, teacher.id);
          if (!job) {
            controller.enqueue(event("failed", { error: "Job không tồn tại hoặc đã hết hạn" }));
            controller.close();
            active = false;
            return;
          }

          const value = toVocabularyImportJobEvent(job);
          const version = `${value.updatedAt}:${value.status}:${value.progress}`;
          if (version !== lastVersion) {
            const eventName = value.status === "COMPLETED"
              ? "completed"
              : value.status === "FAILED"
                ? "failed"
                : "progress";
            controller.enqueue(event(eventName, value, version));
            lastVersion = version;
            if (value.status === "COMPLETED" || value.status === "FAILED") {
              controller.close();
              active = false;
              return;
            }
          } else if (Date.now() - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
            lastHeartbeatAt = Date.now();
          }
        } catch (error) {
          controller.enqueue(event("failed", {
            error: error instanceof Error ? error.message : "Không thể đọc trạng thái job",
          }));
          controller.close();
          active = false;
          return;
        }
        timer = setTimeout(poll, POLL_INTERVAL_MS);
      };
      void poll();
    },
    cancel() {
      active = false;
      if (timer) clearTimeout(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
