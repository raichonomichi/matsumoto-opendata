import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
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
import {
  AREA_GUIDE_CATEGORY_SPECS,
  buildAreaGuideView,
  DISTRICT_GUIDE_EMOJIS,
  formatIntJa,
} from "./area-guide";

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

describe("area-guide", () => {
  it("builds the 7 approved categories grouped into lifestage (4) and purpose (3) with 3 distinct districts each", async () => {
    const dataset = await loadDataset();
    const view = buildAreaGuideView(dataset);

    expect(view.categories).toHaveLength(7);
    expect(view.lifestageCategories).toHaveLength(4);
    expect(view.purposeCategories).toHaveLength(3);

    expect(view.categories.map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(view.categories.map((c) => c.title)).toEqual([
      "車なしで便利に暮らしたい人（単身・学生・転勤）",
      "街なかで便利に子育てしたいファミリー",
      "郊外でのびのび子育てしたいファミリー",
      "セカンドライフ・将来も安心して暮らしたいシニア世代",
      "自然・里山・山のそばで暮らしたい人",
      "温泉や文化を身近に楽しみたい人",
      "二拠点・リモートワークで暮らしたい人",
    ]);

    expect(
      view.categories.map((c) =>
        c.recommendations.map((rec) => rec.district.id),
      ),
    ).toEqual([
      ["daiichi", "joto", "shonan"],
      ["kamada", "shonai", "johoku"],
      ["shimauchi", "hata", "azusagawa"],
      ["daini", "chuo", "hongo"],
      ["shiga", "azumi", "nagawa"],
      ["hongo", "satoyamabe", "daisan"],
      ["daiichi", "chuo", "yoshikawa"],
    ]);

    const uniqueDistrictIds = new Set(
      view.categories.flatMap((c) =>
        c.recommendations.map((rec) => rec.district.id),
      ),
    );
    expect(uniqueDistrictIds.size).toBe(18);
  });

  it("assigns distinct category and district emojis with consistent icons for shared districts", async () => {
    const dataset = await loadDataset();
    const view = buildAreaGuideView(dataset);

    const categoryEmojis = view.categories.map((c) => c.emoji);
    expect(categoryEmojis).toEqual(["🚃", "🏫", "🏡", "🍵", "🏔️", "♨️", "💻"]);
    expect(new Set(categoryEmojis).size).toBe(7);

    const uniqueDistrictIds = new Set(
      view.categories.flatMap((c) =>
        c.recommendations.map((rec) => rec.district.id),
      ),
    );
    expect(new Set(Object.keys(DISTRICT_GUIDE_EMOJIS))).toEqual(
      uniqueDistrictIds,
    );

    const seenByDistrict = new Map<string, string>();
    for (const cat of view.categories) {
      const emojisInCategory = cat.recommendations.map((rec) => rec.emoji);
      expect(new Set(emojisInCategory).size).toBe(3);

      for (const rec of cat.recommendations) {
        expect(rec.emoji.trim().length).toBeGreaterThan(0);
        const prev = seenByDistrict.get(rec.district.id);
        if (prev !== undefined) {
          expect(rec.emoji).toBe(prev);
        } else {
          seenByDistrict.set(rec.district.id, rec.emoji);
        }
      }
    }
  });

  it("resolves accurate open-data details for representative districts", async () => {
    const dataset = await loadDataset();
    const view = buildAreaGuideView(dataset);

    const byCatId = new Map(view.categories.map((c) => [c.id, c]));

    const carFree = byCatId.get("car-free-single");
    const daiichi = carFree?.recommendations.find(
      (r) => r.district.id === "daiichi",
    );
    expect(daiichi).toBeDefined();
    expect(daiichi?.detail.stations.map((s) => s.name)).toContain("松本");
    expect(daiichi?.detail.busRouteCount).toBe(25);
    expect(daiichi?.detail.areaReference.status).toBe("aggregated");
    expect(daiichi?.cues[0]).toContain("松本駅");

    const suburbanFamily = byCatId.get("suburban-family");
    const shimauchi = suburbanFamily?.recommendations.find(
      (r) => r.district.id === "shimauchi",
    );
    expect(shimauchi?.detail.stations.map((s) => s.name)).toEqual([
      "島高松",
      "島内",
    ]);
    expect(shimauchi?.detail.libraries.map((l) => l.name)).toContain(
      "島内図書館",
    );
    expect(shimauchi?.detail.areaReference.status).toBe("available");
    expect(shimauchi?.detail.areaReference.areaKm2).toBe(14.23);

    const senior = byCatId.get("senior-second-life");
    const hongo = senior?.recommendations.find(
      (r) => r.district.id === "hongo",
    );
    expect(hongo?.detail.welfarePlazas).toHaveLength(2);
    expect(hongo?.detail.libraries.map((l) => l.name)).toContain("本郷図書館");

    const nature = byCatId.get("nature-mountain");
    const shiga = nature?.recommendations.find(
      (r) => r.district.id === "shiga",
    );
    expect(shiga?.district.areaTypeLabel).toBe("山間・高原エリア");
    expect(shiga?.detail.areaReference.densityPerKm2).not.toBeNull();
    const azumi = nature?.recommendations.find(
      (r) => r.district.id === "azumi",
    );
    expect(azumi?.detail.officialLinks.disasterKarteExtraUrl).not.toBeNull();

    const culture = byCatId.get("onsen-culture");
    const daisan = culture?.recommendations.find(
      (r) => r.district.id === "daisan",
    );
    expect(daisan?.detail.libraries.map((l) => l.name)).toContain(
      "あがたの森図書館",
    );
    expect(daisan?.detail.culturalSports.map((f) => f.name)).toContain(
      "松本市美術館",
    );
    expect(daisan?.detail.childCenters.map((f) => f.name)).toContain(
      "あがた児童センター",
    );
  });

  it("excludes subjective ranking or rent-estimate wording across all guide copy", async () => {
    const dataset = await loadDataset();
    const view = buildAreaGuideView(dataset);

    const allText = view.categories
      .flatMap((c) => [
        c.title,
        c.lead,
        c.checkTip,
        ...c.recommendations.flatMap((r) => [
          r.shortTag,
          r.reason,
          ...r.cues,
          r.landmark,
        ]),
      ])
      .join("\n");

    expect(allText).not.toMatch(/家賃|ランキング|順位|スコア|偏差値/);
  });

  it("throws on unknown or duplicate district IDs in category specs and formats integers", async () => {
    const dataset = await loadDataset();
    const firstSpec = AREA_GUIDE_CATEGORY_SPECS[0];
    expect(firstSpec).toBeDefined();
    if (!firstSpec) return;

    expect(() =>
      buildAreaGuideView(dataset, [
        {
          ...firstSpec,
          recommendations: [
            {
              districtId: "non-existent-district",
              shortTag: "テスト",
              reason: "テスト理由",
            },
          ],
        },
      ]),
    ).toThrow(/Unknown districtId "non-existent-district"/);

    expect(() =>
      buildAreaGuideView(dataset, [
        {
          ...firstSpec,
          recommendations: [
            { districtId: "daiichi", shortTag: "1", reason: "理由1" },
            { districtId: "daiichi", shortTag: "2", reason: "理由2" },
          ],
        },
      ]),
    ).toThrow(/Duplicate districtId "daiichi"/);

    expect(() =>
      buildAreaGuideView(dataset, [
        {
          ...firstSpec,
          recommendations: [
            { districtId: "tobu", shortTag: "テスト", reason: "テスト理由" },
          ],
        },
      ]),
    ).toThrow(/Unknown emoji for districtId "tobu"/);

    expect(formatIntJa(12345)).toBe("12,345");
  });
});
