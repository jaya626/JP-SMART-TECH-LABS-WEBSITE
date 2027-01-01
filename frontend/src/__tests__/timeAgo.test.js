import { expect, it } from "vitest";
import { timeAgo } from "../utils/timeAgo";

it.each([
  [20, "Just now"], [5 * 60, "5 min ago"], [3 * 3600, "3 h ago"], [30 * 3600, "Yesterday"], [-60, "Just now"],
])("%i seconds ago", (seconds, text) => {
  const now = Date.UTC(2027, 0, 10, 12);
  expect(timeAgo(now - seconds * 1000, now)).toBe(text);
});

it("shows the date when older, and nothing for a bad value", () => {
  const now = Date.UTC(2027, 0, 10, 12);
  expect(timeAgo("2027-01-02T12:00:00Z", now)).toMatch(/2 Jan 2027/);
  expect(timeAgo("x")).toBe("");
});
