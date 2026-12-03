import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  isDatabaseConfigured: vi.fn(),
  submitContactMessage: vi.fn(),
}));

vi.mock("@/db", () => ({
  getDb: mocks.getDb,
  isDatabaseConfigured: mocks.isDatabaseConfigured,
}));

vi.mock("@/lib/contact-service", () => ({
  CONTACT_MAX_PAYLOAD_BYTES: 32 * 1024,
  submitContactMessage: mocks.submitContactMessage,
}));

import { POST } from "@/app/api/contact/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isDatabaseConfigured.mockReturnValue(true);
});

describe("POST /api/contact", () => {
  it("rejects streamed bodies over the limit without calling persistence", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(32 * 1024 + 1));
      },
      cancel() {
        cancelled = true;
      },
    });

    const requestInit = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      duplex: "half" as const,
    } satisfies RequestInit & { duplex: "half" };
    const request = new Request("http://localhost:3000/api/contact", requestInit);

    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(mocks.submitContactMessage).not.toHaveBeenCalled();
  });

  it("passes valid JSON to the existing validated submission service", async () => {
    const fakeDb = { connection: "test" };
    mocks.getDb.mockReturnValue(fakeDb);
    mocks.submitContactMessage.mockResolvedValue({
      ok: true,
      status: 201,
      id: 8,
      createdAt: "2026-01-01T00:00:00.000Z",
      message: "Message received successfully",
    });
    const request = new Request("http://localhost:3000/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Rafi" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(201);
    expect(mocks.submitContactMessage).toHaveBeenCalledWith(
      fakeDb,
      { name: "Rafi" },
      expect.objectContaining({ headers: request.headers }),
    );
  });

  it.each([
    ["missing", undefined],
    ["unsupported", "text/plain"],
  ])("rejects %s content types before parsing", async (_label, contentType) => {
    const headers = new Headers();
    if (contentType) headers.set("content-type", contentType);
    const request = new Request("http://localhost:3000/api/contact", {
      method: "POST",
      headers,
      body: "not json",
    });

    const response = await POST(request);
    expect(response.status).toBe(415);
    expect(mocks.submitContactMessage).not.toHaveBeenCalled();
  });

  it("returns a generic client error for malformed JSON", async () => {
    const request = new Request("http://localhost:3000/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: "{",
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ code: "INVALID_JSON" });
    expect(mocks.submitContactMessage).not.toHaveBeenCalled();
  });
});
