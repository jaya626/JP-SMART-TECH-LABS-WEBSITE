import { describe, expect, it } from "vitest";
import { getApiErrorMessage, shouldRetryRead } from "../services/api";
import { MAX_QUOTE_FILE_BYTES, QUOTE_FILE_EXTENSIONS } from "../services/quoteService";

describe("getApiErrorMessage", () => {
  it("shows the first field error from a validation response", () => {
    const error = { data: { errors: [{ field: "email", message: "Enter a valid email." }] }, message: "Validation failed" };
    expect(getApiErrorMessage(error)).toBe("Enter a valid email.");
  });

  it("falls back to the error message, then the default", () => {
    expect(getApiErrorMessage({ message: "Order not found" })).toBe("Order not found");
    expect(getApiErrorMessage(null, "Try later")).toBe("Try later");
  });
});

describe("quote upload limits", () => {
  it("matches the 20 MB storage bucket limit", () => {
    expect(MAX_QUOTE_FILE_BYTES).toBe(20 * 1024 * 1024);
  });

  it("accepts 3D model files and rejects executables", () => {
    expect(QUOTE_FILE_EXTENSIONS).toEqual(expect.arrayContaining([".stl", ".obj", ".3mf", ".step"]));
    expect(QUOTE_FILE_EXTENSIONS).not.toContain(".exe");
  });
});

describe("shouldRetryRead", () => {
  const timeout = (method, extra = {}) => ({ config: { method, ...extra }, code: "ECONNABORTED" });

  it("retries a read that timed out or hit a waking server", () => {
    expect(shouldRetryRead(timeout("get"))).toBe(true);
    expect(shouldRetryRead({ config: { method: "get" }, response: { status: 502 } })).toBe(true);
    expect(shouldRetryRead({ config: { method: "get" }, response: { status: 503 } })).toBe(true);
  });

  it("never retries writes, so an order or message is not sent twice", () => {
    expect(shouldRetryRead(timeout("post"))).toBe(false);
    expect(shouldRetryRead(timeout("patch"))).toBe(false);
    expect(shouldRetryRead(timeout("delete"))).toBe(false);
  });

  it("does not retry real answers or after the retry limit", () => {
    expect(shouldRetryRead({ config: { method: "get" }, response: { status: 404 } })).toBe(false);
    expect(shouldRetryRead({ config: { method: "get" }, response: { status: 500 } })).toBe(false);
    expect(shouldRetryRead(timeout("get", { _readRetries: 2 }))).toBe(false);
    expect(shouldRetryRead({ config: { method: "get" }, code: "ERR_CANCELED" })).toBe(false);
  });
});
