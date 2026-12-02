import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyOyakoPreset,
  buildOyakoSearchText,
  createDefaultOyakoFilterCriteria,
  matchesOyakoFacilityFilter,
  type OyakoFilterableFacility,
} from "./oyako-odekake-client";
import { oyakoDatasetSchema } from "./oyako-odekake-schema";

async function loadDataset() {
  const raw = await readFile(
    path.resolve("src/data/oyako-odekake.json"),
    "utf-8",
  );
  return oyakoDatasetSchema.parse(JSON.parse(raw));
}

function toFilterable(
  f: Awaited<ReturnType<typeof loadDataset>>["facilities"][number],
): OyakoFilterableFacility {
  return {
    id: f.id,
    name: f.name,
    venueType: f.venueType,
    category: f.category,
    areaGroup: f.areaGroup,
    district: f.district,
    ageSuitability: f.ageSuitability,
    reservationStatus: f.reservationStatus,
    hasTsudoiNoHiroba: f.hasTsudoiNoHiroba,
    amenities: {
      diaperChanging: f.amenities.diaperChanging.status,
      nursingRoom: f.amenities.nursingRoom.status,
      parking: f.amenities.parking.status,
    },
    lat: f.lat,
    lng: f.lng,
    recommendedRank: f.recommendedRank,
    schedule: f.schedule,
    searchText: buildOyakoSearchText(f, f.district),
  };
}

describe("oyako-odekake generated dataset", () => {
  it("satisfies schema invariants, complete source metadata, and official URL + verifiedAt on all records", async () => {
    const dataset = await loadDataset();
    expect(dataset.counts.kodomoPlaza).toBe(5);
    expect(dataset.counts.jidokanCenter).toBe(26);
    expect(dataset.counts.tsudoiSupported).toBe(19);
    expect(dataset.counts.park).toBe(6);
    expect(dataset.counts.indoor).toBe(31);
    expect(dataset.counts.outdoor).toBe(6);
    expect(dataset.count).toBe(37);
    expect(dataset.facilities).toHaveLength(37);

    const ids = new Set<string>();
    for (const facility of dataset.facilities) {
      expect(ids.has(facility.id)).toBe(false);
      ids.add(facility.id);
      expect(facility.officialUrl).toMatch(/^https?:\/\//);
      expect(facility.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(facility.normalScheduleText.length).toBeGreaterThan(0);
      expect(facility.closedDaysText.length).toBeGreaterThan(0);
      expect(facility.temporaryClosureNotice).toContain("参考");
      expect(facility.temporaryClosureNotice).toContain("公式");
      expect(facility.name).not.toContain("なんぶすくすく");
      expect(facility.name).not.toContain("しいのみ学園");
      expect(facility.name).not.toContain("あるぷキッズ");
      expect(facility.name).not.toContain("放課後児童クラブ");
    }
  });

  it("matches rainy-day infant indoor preset and sunny outdoor preset accurately without promoting unknown to available", async () => {
    const dataset = await loadDataset();
    const filterable = dataset.facilities.map(toFilterable);

    const rainyInfant = filterable.filter((f) =>
      matchesOyakoFacilityFilter(f, applyOyakoPreset("rainy_infant")),
    );
    // 5 こどもプラザ + 19 つどいの広場実施の児童館・児童センター = 24
    expect(rainyInfant).toHaveLength(24);
    expect(rainyInfant.every((f) => f.venueType === "indoor")).toBe(true);
    expect(
      rainyInfant.every((f) => f.ageSuitability.infant === "available"),
    ).toBe(true);

    const sunnyOutdoor = filterable.filter((f) =>
      matchesOyakoFacilityFilter(f, applyOyakoPreset("sunny_outdoor")),
    );
    expect(sunnyOutdoor).toHaveLength(6);
    expect(sunnyOutdoor.every((f) => f.venueType === "outdoor")).toBe(true);

    // Non-tsudoi jidokan (7 facilities) must stay conditional for infant and unknown for nursing/diaper/parking
    const nonTsudoi = dataset.facilities.filter(
      (f) => f.category === "jidokan_center" && !f.hasTsudoiNoHiroba,
    );
    expect(nonTsudoi).toHaveLength(7);
    for (const f of nonTsudoi) {
      expect(f.ageSuitability.infant).toBe("conditional");
      expect(f.amenities.diaperChanging.status).toBe("unknown");
      expect(f.amenities.nursingRoom.status).toBe("unknown");
      expect(f.amenities.parking.status).toBe("unknown");
    }

    // Parks without confirmed diaper/nursing/parking remain "unknown"
    const joyama = dataset.facilities.find((f) => f.id === "joyama-park");
    expect(joyama?.amenities.diaperChanging.status).toBe("unknown");
    expect(joyama?.amenities.nursingRoom.status).toBe("unknown");
    expect(joyama?.amenities.parking.status).toBe("available");

    const yoshikawaPark = dataset.facilities.find(
      (f) => f.id === "yoshikawa-park",
    );
    expect(yoshikawaPark?.amenities.diaperChanging.status).toBe("unknown");
    expect(yoshikawaPark?.amenities.nursingRoom.status).toBe("unknown");
    expect(yoshikawaPark?.amenities.parking.status).toBe("unknown");

    const skypark = filterable.find((f) => f.id === "shinshu-skypark");
    expect(skypark).toBeDefined();
    expect(skypark?.areaGroup).toBe("south");
    if (skypark) {
      expect(
        matchesOyakoFacilityFilter(skypark, {
          ...createDefaultOyakoFilterCriteria(),
          areaGroup: "south",
        }),
      ).toBe(true);
      expect(
        matchesOyakoFacilityFilter(skypark, {
          ...createDefaultOyakoFilterCriteria(),
          areaGroup: "central",
        }),
      ).toBe(false);
    }
  });

  it("reflects Yoshikawa Kodomo Plaza Tue-Sun schedule and LINE registration requirement accurately", async () => {
    const dataset = await loadDataset();
    const yoshikawaPlaza = dataset.facilities.find(
      (f) => f.id === "yoshikawa-kodomo-plaza",
    );
    expect(yoshikawaPlaza).toBeDefined();
    expect(yoshikawaPlaza?.reservationStatus).toBe("registration_required");
    expect(yoshikawaPlaza?.ageSuitability).toEqual({
      infant: "available",
      preschool: "available",
      elementary: "unavailable",
    });
    expect(yoshikawaPlaza?.schedule.kind).toBe("structured");
    if (yoshikawaPlaza?.schedule.kind === "structured") {
      expect(yoshikawaPlaza.schedule.openDays).toEqual([0, 2, 3, 4, 5, 6]);
      expect(yoshikawaPlaza.schedule.mondayHolidayRule).toBe(
        "open_and_close_next_weekday",
      );
    }
  });
});
