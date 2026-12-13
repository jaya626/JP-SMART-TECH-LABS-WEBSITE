import { describe, expect, it } from "vitest";
import { getApiErrorMessage } from "../services/api";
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
