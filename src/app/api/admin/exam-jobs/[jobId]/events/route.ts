import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { publicExamJob } from "@/lib/exam/job-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const encoder = new TextEncoder();

function event(name: string, data: unknown) {
  return encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;
  const initial = await prisma.examJob.findFirst({
    where: { id: jobId, revision: { exam: { createdById: teacher.id } } },
  });
  if (!initial) return Response.json({ error: "Job không tồn tại" }, { status: 404 });

  let active = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastVersion = "";
  let lastHeartbeat = 0;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const poll = async () => {
        if (!active) return;
        try {
          const job = await prisma.examJob.findUnique({ where: { id: jobId } });
          if (!job) {
            controller.enqueue(event("failed", { error: "Job không tồn tại" }));
            controller.close();
            active = false;
            return;
          }
          const payload = publicExamJob(job);
          const version = `${payload.updatedAt}:${payload.status}:${payload.stage}:${payload.progress}`;
          if (version !== lastVersion) {
            const terminal = ["SUCCEEDED", "FAILED", "PARTIAL_FAILURE", "CANCELLED"].includes(payload.status);
            controller.enqueue(event(terminal ? (payload.status === "SUCCEEDED" ? "completed" : "failed") : "progress", payload));
            lastVersion = version;
            if (terminal) {
              controller.close();
              active = false;
              return;
            }
          } else if (Date.now() - lastHeartbeat > 15_000) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
            lastHeartbeat = Date.now();
          }
        } catch (error) {
          controller.enqueue(event("failed", { error: error instanceof Error ? error.message : "Không thể đọc trạng thái job" }));
          controller.close();
          active = false;
          return;
        }
        timer = setTimeout(poll, 1_000);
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

