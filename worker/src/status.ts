export type WorkerStatus = "idle" | "busy" | "paused";

let currentStatus: WorkerStatus = "idle";
let paused = false;

export function workerStatus(): { status: WorkerStatus } {
  return { status: paused ? "paused" : currentStatus } as const;
}

export function markBusy(): void {
  currentStatus = "busy";
}

export function markIdle(): void {
  currentStatus = "idle";
}

export function pauseWorker(): void {
  paused = true;
  currentStatus = "paused";
}

export function resumeWorker(): void {
  paused = false;
  currentStatus = "idle";
}

export function isPaused(): boolean {
  return paused;
}
