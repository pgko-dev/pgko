export class ApiError extends Error {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;

  constructor(response: Response, body: unknown) {
    super(`HTTP ${response.status} ${response.statusText}`.trimEnd());
    this.name = "ApiError";
    this.status = response.status;
    this.headers = response.headers;
    this.body = body;
  }
}

export class ApiNetworkError extends Error {}

export function isTransientUploadError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 408 || error.status === 429 || error.status >= 500;
  }

  return (
    error instanceof ApiNetworkError ||
    (error instanceof DOMException && error.name === "TimeoutError")
  );
}
