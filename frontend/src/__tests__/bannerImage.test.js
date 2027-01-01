import { describe, expect, test } from "vitest";
import { BANNER_RATIO, CENTERED, frameLayout, moveView, wholeZoom, zoomView } from "../utils/bannerImage";

const covers = ({ left, top, width, height }) =>
  left <= 1e-9 && top <= 1e-9 && left + width >= 1 - 1e-9 && top + height >= 1 - 1e-9;

describe("offer banner picture", () => {
  test.each([0.66, 1, 4 / 3, BANNER_RATIO, 3])("ratio %f fills the frame, and fits whole when zoomed out", (ratio) => {
    expect(covers(frameLayout(ratio, CENTERED))).toBe(true);
    const whole = frameLayout(ratio, { ...CENTERED, zoom: wholeZoom(ratio) });
    expect(Math.max(whole.width, whole.height)).toBeCloseTo(1);
    expect(whole.left).toBeCloseTo((1 - whole.width) / 2);
  });

  test("follows the pointer and stops at the picture's edge", () => {
    const before = frameLayout(0.66, CENTERED);
    const moved = moveView(0.66, CENTERED, 0, 0.1);
    expect(frameLayout(0.66, moved).top).toBeCloseTo(before.top + 0.1);
    expect(covers(frameLayout(0.66, moveView(0.66, CENTERED, 5, 5)))).toBe(true);
    expect(covers(frameLayout(0.66, moveView(0.66, CENTERED, -5, -5)))).toBe(true);
  });

  test("zoom stays between the whole picture and the maximum", () => {
    expect(zoomView(1, CENTERED, 0).zoom).toBeCloseTo(wholeZoom(1));
    expect(zoomView(1, CENTERED, 99).zoom).toBe(4);
  });
});
