export type UgcTextEncoding = "utf-8" | "shift_jis";

export type UgcContentCompatibility =
  | { supported: true; encoding: UgcTextEncoding }
  | { supported: false; reason: "binary" | "encoding" | "format" };

// Only identify text UGC here. Note syntax and preview support are deliberately
// not upload requirements, and editor comments have no bearing on this check.
const UGC_RECORD = /[\r\n](?:@(VER|TITLE|ARTIST|BGM|BPM|TICKS|SONGID)\t|#\d+'\d+:)/;

/** Checks the entire stream, including bytes after @ENDHEAD, with bounded memory. */
export async function inspectUgcContent(
  input: ReadableStream<Uint8Array<ArrayBuffer>>,
): Promise<UgcContentCompatibility> {
  const candidates = (["utf-8", "shift_jis"] as const).map((encoding) => ({
    encoding,
    decoder: new TextDecoder(encoding, { fatal: true }),
    valid: true,
    recognized: false,
    tail: "\n",
  }));
  const reader = input.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (value?.includes(0)) return { supported: false, reason: "binary" };

      for (const candidate of candidates) {
        if (!candidate.valid) continue;
        try {
          const text = candidate.tail + candidate.decoder.decode(value, { stream: !done });
          candidate.recognized ||= UGC_RECORD.test(text);
          // Retain just enough to recognize a directive across chunk boundaries.
          candidate.tail = text.slice(-32);
        } catch {
          candidate.valid = false;
        }
      }
      if (done) break;
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }

  // Match the preview decoder: prefer UTF-8 whenever it is valid.
  const decoded = candidates.find((candidate) => candidate.valid);
  if (!decoded) return { supported: false, reason: "encoding" };
  if (!decoded.recognized) return { supported: false, reason: "format" };
  return { supported: true, encoding: decoded.encoding };
}
