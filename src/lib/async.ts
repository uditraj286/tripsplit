import { errorMessage, logWarn } from "@/lib/log";

/**
 * Start an async task from a React event or effect without awaiting it. The task's own code shows
 * expected errors in the UI; anything unexpected is logged instead of becoming an unhandled rejection.
 */
export function runInBackground(task: Promise<unknown>): void {
  task.catch((err: unknown) => logWarn("ui", `Background task failed: ${errorMessage(err)}`));
}
