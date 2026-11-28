import { ApiError, isTransientUploadError } from "./api-error";
import { waitForUploadPoll } from "./upload-session-polling";

function retryDelay(error: unknown, attempt: number): number {
  if (!isTransientUploadError(error) || attempt >= 2) throw error;

  const retryAfter = error instanceof ApiError ? Number(error.headers.get("retry-after")) : 0;
  const delay =
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
  return Math.min(delay, 30_000);
}

export async function retryUploadRequest<Result>(
  request: () => Promise<Result>,
  signal?: AbortSignal,
): Promise<Result> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await request();
    } catch (error) {
      await waitForUploadPoll(retryDelay(error, attempt), signal);
    }
  }
}
