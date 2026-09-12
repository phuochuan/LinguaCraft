import { handleUserActivityHeartbeat } from "@/lib/user-activity-server";

export async function POST(request: Request) {
  return handleUserActivityHeartbeat(request);
}
