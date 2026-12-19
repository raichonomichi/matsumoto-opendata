import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCarFreeQuery,
  CAR_FREE_PRESETS,
  CAR_FREE_QUESTIONS,
  DEFAULT_CAR_FREE_ANSWERS,
  evaluateCarFreeDiagnosis,
  formatLastBusLabel,
  formatMinutesToHHMM,
  parseCarFreeQuery,
} from "./car-free-check-engine";
import {
  type CarFreeDataset,
  carFreeDatasetSchema,
} from "./car-free-check-schema";

async function loadDataset(): Promise<CarFreeDataset> {
  const raw = await readFile(
    path.resolve("src/data/car-free-check.json"),
    "utf-8",
  );
  return carFreeDatasetSchema.parse(JSON.parse(raw));
}

describe("car-free-check-engine", () => {
  it("defines 5 wizard questions and 4 presets covering all answer fields", () => {
    expect(CAR_FREE_QUESTIONS).toHaveLength(5);
    expect(CAR_FREE_QUESTIONS.map((q) => q.step)).toEqual([1, 2, 3, 4, 5]);
    expect(CAR_FREE_QUESTIONS.every((q) => q.shortLabel.length > 0)).toBe(true);
    expect(CAR_FREE_PRESETS).toHaveLength(4);
  });

  it("ranks high-frequency trunk districts at top for late-night commute + Sunday bus usage", async () => {
    const dataset = await loadDataset();
    const latePreset = CAR_FREE_PRESETS.find((p) => p.id === "commute-late");
    expect(latePreset).toBeDefined();
    if (!latePreset) return;

    const output = evaluateCarFreeDiagnosis(dataset, latePreset.answers);
    expect(output.allResults).toHaveLength(35);
    expect(output.topMatches).toHaveLength(5);
    expect(output.highMatchCount).toBeGreaterThanOrEqual(5);

    const topIds = output.topMatches.map((r) => r.district.id);
    expect(topIds).toContain("daiichi");
    expect(topIds).toContain("joto");

    const hongo = output.allResults.find((r) => r.district.id === "hongo");
    expect(hongo?.warnings.some((w) => w.includes("日曜運休"))).toBe(true);

    const iriyamabe = output.allResults.find(
      (r) => r.district.id === "iriyamabe",
    );
    expect(iriyamabe?.matchPercent).toBeLessThan(40);
    expect(iriyamabe?.rank).toBe("hard");
  });

  it("evaluates weekend-only living by Saturday/Sunday schedules and flags no-Sunday districts", async () => {
    const dataset = await loadDataset();
    const weekendPreset = CAR_FREE_PRESETS.find((p) => p.id === "weekend-only");
    expect(weekendPreset).toBeDefined();
    if (!weekendPreset) return;

    const output = evaluateCarFreeDiagnosis(dataset, weekendPreset.answers);
    expect(output.topMatches[0]?.matchPercent).toBe(100);

    const azusagawa = output.allResults.find(
      (r) => r.district.id === "azusagawa",
    );
    expect(azusagawa?.matchPercent).toBeLessThan(30);
    expect(azusagawa?.warnings.some((w) => w.includes("日曜運休"))).toBe(true);

    const weekendWithReturn = evaluateCarFreeDiagnosis(dataset, {
      ...weekendPreset.answers,
      returnTime: "early1830",
    });
    const shonanWeekendReturn = weekendWithReturn.allResults.find(
      (r) => r.district.id === "shonan",
    );
    const shonanReturnCriterion = shonanWeekendReturn?.criteria.find(
      (c) => c.id === "return",
    );
    expect(shonanReturnCriterion?.status).toBe("ng");
    expect(shonanReturnCriterion?.detail).toContain("日曜は松本駅からの便なし");

    const weekendLocalWithReturn = evaluateCarFreeDiagnosis(dataset, {
      ...weekendPreset.answers,
      transitMode: "local",
      returnTime: "early1830",
    });
    const shonanLocalReturn = weekendLocalWithReturn.allResults
      .find((r) => r.district.id === "shonan")
      ?.criteria.find((c) => c.id === "return");
    expect(shonanLocalReturn?.status).toBe("ng");
    expect(shonanLocalReturn?.detail).toContain("日曜運休");
  });

  it("checks the station departure on every selected day instead of the arrival", async () => {
    const dataset = await loadDataset();
    const yasuhara = dataset.districts.find((d) => d.id === "yasuhara");
    expect(yasuhara).toBeDefined();
    const shindaiHospitalSouth = yasuhara?.stops.find(
      (s) => s.name === "信大病院南口",
    );
    expect(shindaiHospitalSouth).toBeDefined();
    if (!yasuhara || !shindaiHospitalSouth) return;

    const singleStopDataset: CarFreeDataset = {
      ...dataset,
      stats: {
        ...dataset.stats,
        mappedStopCount: 1,
        noSundayStopCount: 0,
        noWeekendStopCount: 0,
        weekdayLimitedStopCount: 0,
      },
      districts: dataset.districts.map((d) =>
        d.id === "yasuhara"
          ? {
              ...d,
              stopCount: 1,
              everyWeekdayStopCount: 1,
              weekdayLimitedStopCount: 0,
              saturdayStopCount: 1,
              sundayStopCount: 1,
              stops: [shindaiHospitalSouth],
            }
          : {
              ...d,
              stopCount: 0,
              everyWeekdayStopCount: 0,
              weekdayLimitedStopCount: 0,
              saturdayStopCount: 0,
              sundayStopCount: 0,
              stops: [],
            },
      ),
    };

    const stationReturnOut = evaluateCarFreeDiagnosis(singleStopDataset, {
      weekdayUsage: "commute",
      returnTime: "late21",
      weekendUsage: "both",
      transitMode: "bus_to_station",
      frequencyPref: "high",
    });
    const localOut = evaluateCarFreeDiagnosis(singleStopDataset, {
      weekdayUsage: "commute",
      returnTime: "late21",
      weekendUsage: "both",
      transitMode: "local",
      frequencyPref: "high",
    });

    const yasuharaStation = stationReturnOut.allResults.find(
      (r) => r.district.id === "yasuhara",
    );
    const yasuharaLocal = localOut.allResults.find(
      (r) => r.district.id === "yasuhara",
    );
    const returnCrit = yasuharaStation?.criteria.find((c) => c.id === "return");
    expect(returnCrit?.status).toBe("ng");
    expect(returnCrit?.detail).toContain("平日 18:56");
    expect(returnCrit?.detail).toContain("日曜 15:36");
    expect(yasuharaStation?.matchPercent).toBeLessThan(
      yasuharaLocal?.matchPercent ?? 0,
    );
  });

  it("checks Sunday independently and flags a 20:45 departure arriving after 21:00", async () => {
    const answers = {
      ...DEFAULT_CAR_FREE_ANSWERS,
      weekdayUsage: "low",
      weekendUsage: "sun",
      returnTime: "late21",
    } as const;
    expect(parseCarFreeQuery(buildCarFreeQuery(answers)).answers).toEqual(
      answers,
    );
    const result = evaluateCarFreeDiagnosis(await loadDataset(), answers);
    const wada = result.allResults.find((r) => r.district.id === "wada");
    const last = wada?.criteria.find((c) => c.id === "return");
    expect(last?.detail).toBe("日曜 20:45");
    expect(last?.status).toBe("partial");
    expect(wada?.matchPercent).toBeLessThan(80);
    expect(wada?.matchedStopCount).toBe(0);
  });

  it("applies rail assistance with explicit timetable warning when transitMode is with_rail", async () => {
    const dataset = await loadDataset();
    const railPreset = CAR_FREE_PRESETS.find((p) => p.id === "commute-rail");
    expect(railPreset).toBeDefined();
    if (!railPreset) return;

    const busOnlyOutput = evaluateCarFreeDiagnosis(dataset, {
      ...railPreset.answers,
      transitMode: "bus_to_station",
    });
    const withRailOutput = evaluateCarFreeDiagnosis(
      dataset,
      railPreset.answers,
    );

    const niimuraBusOnly = busOnlyOutput.allResults.find(
      (r) => r.district.id === "niimura",
    );
    const niimuraWithRail = withRailOutput.allResults.find(
      (r) => r.district.id === "niimura",
    );
    expect(niimuraBusOnly?.matchPercent).toBe(0);
    expect(niimuraWithRail?.railAssisted).toBe(true);
    expect(niimuraWithRail?.matchPercent).toBeGreaterThanOrEqual(60);
    expect(
      niimuraWithRail?.warnings.some((w) => w.includes("公式時刻表")),
    ).toBe(true);

    const shonanWithRail = withRailOutput.allResults.find(
      (r) => r.district.id === "shonan",
    );
    expect(shonanWithRail?.railAssisted).toBe(true);
    expect(shonanWithRail?.matchPercent).toBeGreaterThanOrEqual(70);
  });

  it("never produces NaN or out-of-range scores even when optional constraints are disabled", async () => {
    const dataset = await loadDataset();
    const relaxed = evaluateCarFreeDiagnosis(dataset, {
      weekdayUsage: "low",
      returnTime: "any",
      weekendUsage: "none",
      transitMode: "local",
      frequencyPref: "low",
    });

    for (const r of relaxed.allResults) {
      expect(Number.isInteger(r.matchPercent)).toBe(true);
      expect(r.matchPercent).toBeGreaterThanOrEqual(0);
      expect(r.matchPercent).toBeLessThanOrEqual(100);
    }
  });

  it("parses/serializes query params and formats time labels safely", async () => {
    expect(parseCarFreeQuery("")).toEqual({
      answers: DEFAULT_CAR_FREE_ANSWERS,
      hasExplicitQuery: false,
    });

    const parsed = parseCarFreeQuery("?w=low&r=any&e=both&t=with_rail&f=high");
    expect(parsed.hasExplicitQuery).toBe(true);
    expect(parsed.answers).toEqual({
      weekdayUsage: "low",
      returnTime: "any",
      weekendUsage: "both",
      transitMode: "with_rail",
      frequencyPref: "high",
    });

    expect(buildCarFreeQuery(parsed.answers)).toBe(
      "?w=low&r=any&e=both&t=with_rail&f=high",
    );
    expect(parseCarFreeQuery("?w=invalid&r=unknown")).toEqual({
      answers: DEFAULT_CAR_FREE_ANSWERS,
      hasExplicitQuery: false,
    });

    expect(formatMinutesToHHMM(1265)).toBe("21:05");
    expect(formatMinutesToHHMM(null)).toBe("-");

    const dataset = await loadDataset();
    const daiichiStop = dataset.districts.find((d) => d.id === "daiichi")
      ?.stops[0];
    expect(daiichiStop).toBeDefined();
    if (daiichiStop) {
      expect(formatLastBusLabel(daiichiStop)).toContain("松本駅発");
    }
  });
});
