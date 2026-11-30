import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { auth } from "@/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_STDOUT_SIZE = 10 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;
const ALLOWED_EXTENSIONS = new Set([".mp3", ".wav", ".m4a"]);
const ALLOWED_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
]);

type SttWord = {
  word: string;
  start: number | null;
  end: number | null;
};

type SttSegment = {
  start: number;
  end: number;
  text: string;
  words: SttWord[];
};

type SttResult = {
  language: string;
  languageProbability: number;
  duration: number;
  text: string;
  segments: SttSegment[];
};

function configuredTimeoutMs() {
  const configured = Number(process.env.STT_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_TIMEOUT_MS;
}

function runTranscription(audioPath: string): Promise<SttResult> {
  const projectRoot = /* turbopackIgnore: true */ process.cwd();
  const pythonExecutable = process.env.PYTHON_EXECUTABLE?.trim() || "python3";
  const scriptPath = path.join(projectRoot, "scripts", "stt", "transcribe.py");

  return new Promise((resolve, reject) => {
    const child = spawn(pythonExecutable, [scriptPath, audioPath], {
      cwd: process.cwd(),
      env: process.env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutSize = 0;
    let stderrSize = 0;
    let settled = false;
    let terminationError: Error | null = null;

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      callback();
    };

    const timeout = setTimeout(() => {
      terminationError = new Error("Speech transcription timed out");
      child.kill("SIGKILL");
    }, configuredTimeoutMs());

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutSize += chunk.length;
      if (stdoutSize > MAX_STDOUT_SIZE) {
        terminationError = new Error("Transcription output is too large");
        child.kill("SIGKILL");
        return;
      }
      stdout.push(chunk);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrSize >= 64 * 1024) return;
      stderr.push(chunk);
      stderrSize += chunk.length;
    });

    child.on("error", (error) => finish(() => reject(error)));
    child.on("close", (code) => {
      finish(() => {
        if (terminationError) {
          reject(terminationError);
          return;
        }
        if (code !== 0) {
          const detail = Buffer.concat(stderr).toString("utf8").trim();
          reject(new Error(detail || `Python exited with code ${code}`));
          return;
        }

        try {
          resolve(JSON.parse(Buffer.concat(stdout).toString("utf8")) as SttResult);
        } catch {
          reject(new Error("Python returned invalid JSON"));
        }
      });
    });
  });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "teacher") {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  let temporaryDirectory: string | null = null;

  try {
    const formData = await request.formData();
    const audio = formData.get("audio");

    if (!(audio instanceof File)) {
      return NextResponse.json({ message: "Audio file is required" }, { status: 400 });
    }
    if (audio.size === 0) {
      return NextResponse.json({ message: "Audio file is empty" }, { status: 400 });
    }
    if (audio.size > MAX_FILE_SIZE) {
      return NextResponse.json({ message: "Audio file must not exceed 50 MB" }, { status: 413 });
    }

    const extension = path.extname(audio.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension) || !ALLOWED_MIME_TYPES.has(audio.type)) {
      return NextResponse.json({ message: "Unsupported audio format" }, { status: 415 });
    }

    temporaryDirectory = await mkdtemp(path.join(tmpdir(), "linguacraft-stt-"));
    const audioPath = path.join(temporaryDirectory, `audio${extension}`);
    await writeFile(audioPath, Buffer.from(await audio.arrayBuffer()));

    console.info("[stt-test] Transcription started", {
      filename: audio.name,
      fileSize: audio.size,
    });
    const startedAt = Date.now();
    const result = await runTranscription(audioPath);
    console.info("[stt-test] Transcription completed", {
      filename: audio.name,
      segmentCount: result.segments.length,
      processingTimeMs: Date.now() - startedAt,
    });

    return NextResponse.json(result);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(
      "[stt-test] Transcription failed",
      errorMessage,
    );
    if (errorMessage === "Speech transcription timed out") {
      return NextResponse.json({ message: errorMessage }, { status: 504 });
    }
    return NextResponse.json({ message: "Speech transcription failed" }, { status: 500 });
  } finally {
    if (temporaryDirectory) {
      await rm(temporaryDirectory, { recursive: true, force: true }).catch((error) => {
        console.error(
          "[stt-test] Temporary file cleanup failed",
          error instanceof Error ? error.message : error,
        );
      });
    }
  }
}
