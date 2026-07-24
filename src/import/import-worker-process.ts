import { spawn } from "node:child_process";
import { appendFileSync, closeSync, mkdirSync, openSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";

type StartQuestionImportWorkerOptions = {
  jobId: string;
  force?: boolean;
  mode?: "standard" | "bulk";
};

export function startQuestionImportWorker({ jobId, force, mode = "bulk" }: StartQuestionImportWorkerOptions) {
  const command = process.execPath;
  const tsxCliPath = path.join(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
  const workerPath = path.join(process.cwd(), "src", "workers", "runner.ts");
  const workerName = mode === "bulk" ? "question_import_bulk" : "question_import";
  const args = [tsxCliPath, workerPath, workerName, "--job-id", jobId];

  if (force) {
    args.push("--force");
  }

  const logDir = path.join(process.cwd(), "logs");
  mkdirSync(logDir, { recursive: true });

  const logPath = path.join(logDir, `${workerName}-${jobId}.log`);
  const logFd = openSync(logPath, "a");
  const child = spawn(command, args, {
    cwd: process.cwd(),
    detached: false,
    env: process.env,
    stdio: ["ignore", logFd, logFd],
    windowsHide: true
  });

  child.on("error", (error) => {
    appendFileSync(logPath, `\nworker_spawn_error:${error instanceof Error ? error.message : String(error)}\n`);
    void markPendingJobFailed(jobId, `worker_spawn_error:${error instanceof Error ? error.message : String(error)}`);
  });

  child.on("exit", (code, signal) => {
    closeSync(logFd);

    if (code === 0) {
      return;
    }

    const reason = `worker_exited_before_completion:${code ?? "null"}:${signal ?? "null"}; log=${logPath}`;
    appendFileSync(logPath, `\n${reason}\n`);
    void markPendingJobFailed(jobId, reason);
  });

  child.unref();

  return child.pid;
}

async function markPendingJobFailed(jobId: string, lastError: string) {
  const job = await prisma.questionImportJob.findUnique({
    where: { id: jobId },
    select: { status: true }
  });

  if (job?.status !== "pending") {
    return;
  }

  await prisma.questionImportJob.update({
    where: { id: jobId },
    data: {
      status: "failed",
      lastError
    }
  });
}
