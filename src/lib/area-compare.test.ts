import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAreaCompareQuery,
  buildSideBySideComparison,
  DEFAULT_DISTRICT_A_ID,
  DEFAULT_DISTRICT_B_ID,
  filterDistricts,
  parseAreaCompareQuery,
  resolveSelectedDistrictPair,
} from "./area-compare-engine";
import {
  type AreaCompareDataset,
  areaCompareDatasetSchema,
} from "./area-compare-schema";

async function loadDataset(): Promise<AreaCompareDataset> {
  const raw = await readFile(
    path.resolve("src/data/area-compare.json"),
    "utf-8",
  );
  return areaCompareDatasetSchema.parse(JSON.parse(raw));
}

describe("area-compare-engine", () => {
  it("resolves default central vs suburban pair and falls back cleanly on unknown ids", async () => {
    const dataset = await loadDataset();
    const resolvedDefault = resolveSelectedDistrictPair(dataset);
    expect(resolvedDefault.districtA.id).toBe(DEFAULT_DISTRICT_A_ID);
    expect(resolvedDefault.districtB.id).toBe(DEFAULT_DISTRICT_B_ID);
    expect(resolvedDefault.districtA.areaType).toBe("central");
    expect(resolvedDefault.districtB.areaType).toBe("suburban");
    expect(resolvedDefault.isSameDistrict).toBe(false);

    const fallback = resolveSelectedDistrictPair(
      dataset,
      "non-existent",
      "azusagawa",
    );
    expect(fallback.districtA.id).toBe(DEFAULT_DISTRICT_A_ID);
    expect(fallback.districtB.id).toBe("azusagawa");
  });

  it("compares central and suburban districts uniformly and marks missing individual areas", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "johoku", "azusagawa");

    expect(view.districtA.name).toBe("城北");
    expect(view.districtB.name).toBe("梓川");
    expect(view.areaDensityComparable).toBe(false);

    const areaRow = view.populationRows.find((r) => r.id === "area-reference");
    expect(areaRow?.cellA.availability).toBe("missing");
    expect(areaRow?.cellA.primary).toContain("未公表");
    expect(areaRow?.cellB.availability).toBe("available");
    expect(areaRow?.cellB.primary).toContain("42.39 km²");
    expect(areaRow?.neutralDiff).toContain("単純比較不可");

    const railRow = view.transitRows.find((r) => r.id === "railway-stations");
    expect(railRow?.cellA.availability).toBe("zero");
    expect(railRow?.cellB.availability).toBe("zero");

    const libRow = view.facilityRows.find((r) => r.id === "libraries");
    expect(libRow?.cellA.availability).toBe("available");
    expect(libRow?.cellA.secondary).toContain("中央図書館");
    expect(libRow?.cellB.availability).toBe("available");
    expect(libRow?.cellB.secondary).toContain("梓川図書館");
  });

  it("allows numerical area/density comparison when both districts disclose individual areas", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "azusagawa", "shiga");

    expect(view.areaDensityComparable).toBe(true);
    const areaRow = view.populationRows.find((r) => r.id === "area-reference");
    expect(areaRow?.cellA.availability).toBe("available");
    expect(areaRow?.cellB.availability).toBe("available");
    expect(areaRow?.neutralDiff).toContain("人/km²");
  });

  it("handles zero-bus-stop district (新村) and aggregated Kotobuki areas explicitly", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "niimura", "kotobuki");

    const busRow = view.transitRows.find((r) => r.id === "bus-stops");
    expect(busRow?.cellA.availability).toBe("zero");
    expect(busRow?.cellA.primary).toContain("0 停留所");
    expect(busRow?.cellA.note).toContain("GTFS-JP");

    const railRow = view.transitRows.find((r) => r.id === "railway-stations");
    expect(railRow?.cellA.availability).toBe("available");
    expect(railRow?.cellA.secondary).toContain("北新・松本大学前");
    expect(railRow?.cellB.availability).toBe("zero");

    const areaRow = view.populationRows.find((r) => r.id === "area-reference");
    expect(areaRow?.cellB.availability).toBe("missing");
    expect(areaRow?.cellB.note).toContain("9.47 km²");
  });

  it("detects identical district selection and provides cautions without ranking or rent estimates", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "hata", "hata");

    expect(view.isSameDistrict).toBe(true);
    expect(view.cautions[0]).toContain("波田地区");

    const metricLabelsAndValues = [
      ...view.populationRows,
      ...view.transitRows,
      ...view.facilityRows,
    ]
      .map((r) => `${r.label} ${r.cellA.primary} ${r.cellB.primary}`)
      .join("\n");
    expect(metricLabelsAndValues).not.toMatch(
      /家賃|ランキング|順位|スコア|偏差値/,
    );
    const cautionText = view.cautions.join("\n");
    expect(cautionText).toContain(
      "順位付け・総合スコア・家賃推定は一切行いません",
    );
    expect(cautionText).toContain("便利さを断定しないでください");
  });

  it("filters districts by area type and keyword across chokai, stations, and facilities", async () => {
    const dataset = await loadDataset();

    const mountains = filterDistricts(dataset.districts, "mountain", "");
    expect(mountains.map((d) => d.name)).toEqual([
      "入山辺",
      "四賀",
      "安曇",
      "奈川",
    ]);

    const byStation = filterDistricts(dataset.districts, "all", "平田");
    expect(byStation.some((d) => d.id === "yoshikawa")).toBe(true);

    const byChokai = filterDistricts(dataset.districts, "central", "征矢野");
    expect(byChokai.map((d) => d.id)).toEqual(["kamada"]);
  });

  it("parses and builds URL query parameters deterministically", () => {
    expect(parseAreaCompareQuery("?a=johoku&b=azusagawa")).toEqual({
      districtAId: "johoku",
      districtBId: "azusagawa",
    });
    expect(parseAreaCompareQuery("")).toEqual({
      districtAId: null,
      districtBId: null,
    });
    expect(buildAreaCompareQuery("daiichi", "hata")).toBe("?a=daiichi&b=hata");
  });
});
