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
  CHOKAI_DISTRICT_GUIDE_URL,
  DISTRICT_LANDMARKS,
  formatDistrictWithLandmark,
  getDistrictLandmark,
} from "./area-compare-landmarks";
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

describe("area-compare-landmarks", () => {
  it("defines non-empty landmarks for all 35 districts with no extra keys", async () => {
    const dataset = await loadDataset();
    const datasetIds = new Set(dataset.districts.map((d) => d.id));
    const landmarkKeys = new Set(Object.keys(DISTRICT_LANDMARKS));

    expect(landmarkKeys.size).toBe(35);
    expect(landmarkKeys).toEqual(datasetIds);

    for (const d of dataset.districts) {
      const landmark = getDistrictLandmark(d.id);
      expect(landmark.trim().length).toBeGreaterThan(0);
    }

    const daiichi = dataset.districts.find((d) => d.id === "daiichi");
    expect(daiichi).toBeDefined();
    if (daiichi) {
      expect(formatDistrictWithLandmark(daiichi)).toBe(
        "第一地区（松本駅お城口・中町周辺）",
      );
    }
    expect(CHOKAI_DISTRICT_GUIDE_URL).toBe(
      "https://www.city.matsumoto.nagano.jp/site/chiku-info/57661.html",
    );
  });
});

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

  it("builds name-first summaryRows with limitation notes and nextSteps for initial pair", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "daiichi", "hata");

    expect(view.summaryRows).toHaveLength(5);
    expect(view.summaryRows.map((r) => r.id)).toEqual([
      "summary-stations",
      "summary-bus-stops",
      "summary-schools",
      "summary-library-kominkan",
      "summary-disaster",
    ]);

    const stationSummary = view.summaryRows[0];
    expect(stationSummary?.cellA.primary).toContain("松本駅");
    expect(stationSummary?.cellB.primary).toContain("波田駅");
    expect(stationSummary?.cellB.primary).toContain("新島々駅");
    expect(stationSummary?.limitationNote).toContain("徒歩時間");

    const busSummary = view.summaryRows[1];
    expect(busSummary?.limitationNote).toContain("便数");

    const schoolSummary = view.summaryRows[2];
    expect(schoolSummary?.cellA.primary).toBe("地区内に所在校なし");
    expect(schoolSummary?.cellB.primary).toContain("波田小学校");
    expect(schoolSummary?.limitationNote).toContain("通学指定校");

    const libSummary = view.summaryRows[3];
    expect(libSummary?.cellA.primary).toContain("第一地区公民館");
    expect(libSummary?.cellB.primary).toContain("波田図書館");

    const disasterSummary = view.summaryRows[4];
    expect(disasterSummary?.limitationNote).toContain("番地");

    expect(view.nextSteps.map((s) => s.title)).toEqual([
      "候補物件から駅まで実際に歩く",
      "通勤時間帯の便を確認する",
      "物件の住所で市のハザードマップを見る",
    ]);
    expect(view.nextSteps[0]?.detail).toContain("第一地区");
    expect(view.nextSteps[0]?.detail).toContain("波田地区");
    expect(view.nextSteps[1]?.href).toBe("/last-bus/");
    expect(view.nextSteps[2]?.href).toBe("#section-disaster");
  });

  it("tailors walk step detail when one or neither district has railway stations", async () => {
    const dataset = await loadDataset();
    const oneRail = buildSideBySideComparison(dataset, "daiichi", "azusagawa");
    expect(oneRail.nextSteps[0]?.detail).toContain("第一地区");
    expect(oneRail.nextSteps[0]?.detail).toContain(
      "梓川地区（地区内に駅なし）",
    );

    const noRail = buildSideBySideComparison(dataset, "johoku", "azusagawa");
    expect(noRail.nextSteps[0]?.detail).toContain(
      "ともに地区内に鉄道駅がないため",
    );
  });

  it("compares central and suburban districts with name-first facility order and missing area marks", async () => {
    const dataset = await loadDataset();
    const view = buildSideBySideComparison(dataset, "johoku", "azusagawa");

    expect(view.districtA.name).toBe("城北");
    expect(view.districtB.name).toBe("梓川");
    expect(view.areaDensityComparable).toBe(false);

    expect(view.facilityRows.map((r) => r.id)).toEqual([
      "schools",
      "libraries",
      "kominkan",
      "welfare-plazas",
      "branch-and-parks",
    ]);

    const areaRow = view.populationRows.find((r) => r.id === "area-reference");
    expect(areaRow?.cellA.availability).toBe("missing");
    expect(areaRow?.cellA.primary).toContain("未公表");
    expect(areaRow?.cellB.availability).toBe("available");
    expect(areaRow?.cellB.primary).toContain("42.39 km²");
    expect(areaRow?.neutralDiff).toContain("単純比較不可");

    const railRow = view.transitRows.find((r) => r.id === "railway-stations");
    expect(railRow?.cellA.availability).toBe("zero");
    expect(railRow?.cellA.primary).toBe("地区内に駅なし");
    expect(railRow?.cellB.availability).toBe("zero");
    expect(railRow?.limitationNote).toContain("徒歩時間");

    const schoolRow = view.facilityRows.find((r) => r.id === "schools");
    expect(schoolRow?.cellA.primary).toContain("開智小学校");
    expect(schoolRow?.cellB.primary).toContain("梓川小学校");
    expect(schoolRow?.limitationNote).toContain("通学指定校");

    const libRow = view.facilityRows.find((r) => r.id === "libraries");
    expect(libRow?.cellA.availability).toBe("available");
    expect(libRow?.cellA.primary).toContain("中央図書館");
    expect(libRow?.cellB.availability).toBe("available");
    expect(libRow?.cellB.primary).toContain("梓川図書館");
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

    const busSummary = view.summaryRows.find(
      (r) => r.id === "summary-bus-stops",
    );
    expect(busSummary?.cellA.primary).toBe("対象バス停なし");
    expect(busSummary?.cellA.availability).toBe("zero");

    const busRow = view.transitRows.find((r) => r.id === "bus-stops");
    expect(busRow?.cellA.availability).toBe("zero");
    expect(busRow?.cellA.primary).toBe("対象停留所なし");
    expect(busRow?.cellA.secondary).toContain("0 停留所");
    expect(busRow?.cellA.note).toContain("GTFS-JP");

    const railRow = view.transitRows.find((r) => r.id === "railway-stations");
    expect(railRow?.cellA.availability).toBe("available");
    expect(railRow?.cellA.primary).toContain("北新・松本大学前");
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
    expect(view.nextSteps[0]?.detail).toContain("波田地区");

    const allTexts = [
      ...view.summaryRows.map(
        (r) =>
          `${r.label} ${r.limitationNote} ${r.cellA.primary} ${r.cellA.secondary} ${r.cellB.primary} ${r.cellB.secondary}`,
      ),
      ...view.populationRows.map(
        (r) => `${r.label} ${r.cellA.primary} ${r.cellB.primary}`,
      ),
      ...view.transitRows.map(
        (r) => `${r.label} ${r.cellA.primary} ${r.cellB.primary}`,
      ),
      ...view.facilityRows.map(
        (r) => `${r.label} ${r.cellA.primary} ${r.cellB.primary}`,
      ),
    ].join("\n");

    expect(allTexts).not.toMatch(/家賃|ランキング|順位|スコア|偏差値/);
    const cautionText = view.cautions.join("\n");
    expect(cautionText).toContain(
      "順位付け・総合スコア・家賃推定は一切行いません",
    );
    expect(cautionText).toContain("便利さを断定しないでください");
  });

  it("filters districts by area type, landmarks, stations, facilities, and whitespace-normalized chokai", async () => {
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

    const byStationWithSuffix = filterDistricts(
      dataset.districts,
      "all",
      "波田駅",
    );
    expect(byStationWithSuffix.map((d) => d.id)).toEqual(["hata"]);

    const byChokai = filterDistricts(dataset.districts, "central", "征矢野");
    expect(byChokai.map((d) => d.id)).toEqual(["kamada"]);

    const byLandmarkCastle = filterDistricts(
      dataset.districts,
      "all",
      "松本城",
    );
    expect(byLandmarkCastle.map((d) => d.id)).toContain("chuo");

    const byLandmarkOshiroguchi = filterDistricts(
      dataset.districts,
      "all",
      "お城口",
    );
    expect(byLandmarkOshiroguchi.map((d) => d.id)).toContain("daiichi");

    const byLandmarkOnsen = filterDistricts(
      dataset.districts,
      "all",
      "浅間温泉",
    );
    expect(byLandmarkOnsen.map((d) => d.id)).toContain("hongo");

    const bySpacedChokai = filterDistricts(dataset.districts, "all", "大村");
    expect(bySpacedChokai.map((d) => d.id)).toContain("hongo");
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
