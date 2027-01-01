import { describe, expect, it } from "vitest";
import { formatDistanceBadge, haversineDistanceKm } from "./geo";

describe("haversineDistanceKm", () => {
  it("computes realistic distance between Matsumoto Station and Matsumoto Castle", () => {
    const km = haversineDistanceKm(36.2309, 137.9644, 36.2386, 137.9701);
    expect(km).toBeGreaterThan(0.85);
    expect(km).toBeLessThan(1.15);
    expect(haversineDistanceKm(36.2309, 137.9644, 36.2309, 137.9644)).toBe(0);
    expect(
      haversineDistanceKm(36.2386, 137.9701, 36.2309, 137.9644),
    ).toBeCloseTo(km, 10);
  });

  it("keeps antipodal points within the asin domain", () => {
    expect(haversineDistanceKm(0, 0, 0, 180)).toBeCloseTo(Math.PI * 6371, 6);
  });
});

describe("formatDistanceBadge", () => {
  it("formats sub-km distances in meters and km distances with one decimal", () => {
    expect(formatDistanceBadge(0)).toBe("現在地から 約0m");
    expect(formatDistanceBadge(0.456)).toBe("現在地から 約456m");
    expect(formatDistanceBadge(0.9999)).toBe("現在地から 約1000m");
    expect(formatDistanceBadge(1.0)).toBe("現在地から 約1.0km");
    expect(formatDistanceBadge(2.34)).toBe("現在地から 約2.3km");
  });
});
