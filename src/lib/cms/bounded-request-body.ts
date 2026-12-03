import { CmsError } from "./errors";

export async function readBoundedRequestBody(
  request: Request,
  maxBytes: number,
  tooLargeMessage: string,
): Promise<Buffer> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error("Request body byte limit must be a positive safe integer.");
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes) {
    throw new CmsError("PAYLOAD_TOO_LARGE", tooLargeMessage, 413);
  }

  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Preserve the size-limit response if the client disconnected.
        }
        throw new CmsError("PAYLOAD_TOO_LARGE", tooLargeMessage, 413);
      }
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    if (error instanceof CmsError) throw error;
    throw new CmsError("INVALID_REQUEST", "Unable to read request body.", 400);
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}
