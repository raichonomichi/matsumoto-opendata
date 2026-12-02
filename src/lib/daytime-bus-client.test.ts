import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectAllOriginSuggestionNames,
  DAYTIME_DEMO_PRESETS,
  evaluatePlanSafely,
  formatStopWithPlatform,
  resolveInitialQueryFromParams,
  STATUS_PRESENTATION,
  sanitizeExternalHref,
} from "./daytime-bus-client";
import { daytimeBusDatasetSchema } from "./daytime-bus-schema";

describe("daytime-bus client helpers", () => {
  it("evaluates all 5 demo presets against generated dataset with expected status", async () => {
    const raw = await readFile(
      path.resolve("src/data/daytime-bus.json"),
      "utf-8",
    );
    const dataset = daytimeBusDatasetSchema.parse(JSON.parse(raw));

    const expectedStatuses = new Map<string, string>([
      ["weekday-hospital", "roundtrip_available"],
      ["weekend-shopping", "roundtrip_available"],
      ["suspended-day", "suspended_day"],
      ["no-return-bus", "no_return_bus"],
      ["uncovered-route", "uncovered_route"],
    ]);

    expect(DAYTIME_DEMO_PRESETS).toHaveLength(5);
    for (const preset of DAYTIME_DEMO_PRESETS) {
      const outcome = evaluatePlanSafely(dataset, preset.query);
      expect(outcome.ok).toBe(true);
      expect(outcome.result).not.toBeNull();
      if (outcome.result) {
        expect(outcome.result.status).toBe(expectedStatuses.get(preset.id));
        expect(
          STATUS_PRESENTATION[outcome.result.status].badgeLabel.length,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("handles invalid date/time inputs safely without throwing", async () => {
    const raw = await readFile(
      path.resolve("src/data/daytime-bus.json"),
      "utf-8",
    );
    const dataset = daytimeBusDatasetSchema.parse(JSON.parse(raw));

    expect(
      evaluatePlanSafely(dataset, {
        originStopName: "松本駅お城口",
        facilityId: "shinshu-univ-hospital",
        dateYmd: "2026-02-30",
        arriveByTime: "09:10",
        returnAfterTime: "11:30",
      }),
    ).toMatchObject({ ok: false, result: null });

    expect(
      evaluatePlanSafely(dataset, {
        originStopName: "松本駅お城口",
        facilityId: "shinshu-univ-hospital",
        dateYmd: "2026-12-02",
        arriveByTime: "invalid",
        returnAfterTime: "11:30",
      }),
    ).toMatchObject({ ok: false, result: null });

    expect(
      evaluatePlanSafely(dataset, {
        originStopName: "松本駅お城口",
        facilityId: "unknown-facility",
        dateYmd: "2026-12-02",
        arriveByTime: "09:10",
        returnAfterTime: "11:30",
      }),
    ).toMatchObject({ ok: false, result: null });
  });

  it("sanitizes URLs, formats stop platforms, resolves URL queries, and lists pilot + uncovered stops", async () => {
    const raw = await readFile(
      path.resolve("src/data/daytime-bus.json"),
      "utf-8",
    );
    const dataset = daytimeBusDatasetSchema.parse(JSON.parse(raw));

    expect(sanitizeExternalHref("https://example.com/path?a=1")).toBe(
      "https://example.com/path?a=1",
    );
    expect(sanitizeExternalHref("javascript:alert(1)")).toBe("#");
    expect(sanitizeExternalHref("not-a-url")).toBe("#");

    expect(formatStopWithPlatform("松本駅お城口", "21")).toBe(
      "松本駅お城口（21番のりば）",
    );
    expect(formatStopWithPlatform("信大病院玄関前", "")).toBe("信大病院玄関前");

    const suggestions = collectAllOriginSuggestionNames(dataset);
    expect(
      suggestions.some((s) => s.name === "松本駅お城口" && s.isPilot),
    ).toBe(true);
    expect(suggestions.some((s) => s.name === "浅間温泉" && !s.isPilot)).toBe(
      true,
    );

    const fromPreset = resolveInitialQueryFromParams(
      new URLSearchParams("preset=no-return-bus"),
      dataset,
      "2026-12-02",
    );
    expect(fromPreset.facilityId).toBe("tsuruya-namiyanagi");

    const fromParams = resolveInitialQueryFromParams(
      new URLSearchParams(
        "origin=松本バスターミナル&facility=icity21&date=2026-12-06&arrive=10:30&return=13:30",
      ),
      dataset,
      "2026-12-02",
    );
    expect(fromParams).toEqual({
      originStopName: "松本バスターミナル",
      facilityId: "icity21",
      dateYmd: "2026-12-06",
      arriveByTime: "10:30",
      returnAfterTime: "13:30",
    });
  });
});
