import { describe, expect, it } from "vitest";
import { ema, median, percentile, rsi } from "@/lib/indicators";

describe("ema", () => {
  it("returns null when there isn't enough data", () => {
    expect(ema([1, 2, 3], 5)).toBeNull();
  });

  it("seeds with an SMA then smooths forward", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8];
    const result = ema(values, 3);
    expect(result).not.toBeNull();
    // Should land between the simple average of the seed window and the last value.
    expect(result!).toBeGreaterThan(3);
    expect(result!).toBeLessThan(8);
  });
});

describe("rsi", () => {
  it("returns null when there isn't enough data", () => {
    expect(rsi([1, 2, 3], 14)).toBeNull();
  });

  it("is 100 for a strictly increasing series (no losses)", () => {
    const values = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(rsi(values, 14)).toBe(100);
  });

  it("is between 0 and 100 for mixed data", () => {
    const values = [10, 11, 9, 12, 8, 13, 7, 14, 6, 15, 10, 11, 9, 12, 13];
    const r = rsi(values, 14);
    expect(r).not.toBeNull();
    expect(r!).toBeGreaterThanOrEqual(0);
    expect(r!).toBeLessThanOrEqual(100);
  });
});

describe("median", () => {
  it("returns 0 for an empty array", () => {
    expect(median([])).toBe(0);
  });

  it("averages the two middle values for an even-length array", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("picks the middle value for an odd-length array, order-independent", () => {
    expect(median([5, 1, 3])).toBe(3);
  });
});

describe("percentile", () => {
  it("returns 0 for an empty array", () => {
    expect(percentile([], 0.5)).toBe(0);
  });

  it("returns the max for the 100th percentile", () => {
    expect(percentile([1, 2, 3, 4, 5], 1)).toBe(5);
  });

  it("returns the min for the 0th percentile", () => {
    expect(percentile([1, 2, 3, 4, 5], 0)).toBe(1);
  });
});
