import { describe, expect, it } from "vitest";
import {
  applyOyakoPreset,
  buildOyakoSearchText,
  compareOyakoFacilities,
  createDefaultOyakoFilterCriteria,
  detectActiveOyakoPreset,
  formatOyakoDistanceBadge,
  matchesOyakoFacilityFilter,
  type OyakoFilterableFacility,
} from "./oyako-odekake-client";
import {
  buildTargetDateForOyakoPreset,
  evaluateOyakoSchedule,
  formatOyakoMinutes,
  haversineDistanceKm,
  type OyakoScheduleEvaluation,
} from "./oyako-odekake-schedule";
import type { OyakoFacility } from "./oyako-odekake-schema";

const SAMPLE_HOLIDAYS: Record<string, string> = {
  "2026-05-04": "みどりの日",
  "2026-05-05": "こどもの日",
  "2026-05-06": "休日",
  "2026-11-23": "勤労感謝の日",
};

const facilities: OyakoFilterableFacility[] = [
  {
    id: "chikuma-kodomo-plaza",
    name: "筑摩こどもプラザ",
    venueType: "indoor",
    category: "kodomo_plaza",
    areaGroup: "central",
    district: "庄内",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "unavailable",
    },
    reservationStatus: "registration_required",
    hasTsudoiNoHiroba: false,
    amenities: {
      diaperChanging: "available",
      nursingRoom: "available",
      parking: "available",
    },
    lat: 36.2221,
    lng: 137.9776,
    recommendedRank: 1,
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5],
      defaultWindow: { openMinutes: 510, closeMinutes: 1020 },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    searchText: "筑摩こどもプラザ 屋内 庄内 ベビーベッド 授乳室 駐車場",
  },
  {
    id: "agata-jidokan-center",
    name: "あがた児童センター",
    venueType: "indoor",
    category: "jidokan_center",
    areaGroup: "central",
    district: "第三",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    reservationStatus: "not_required",
    hasTsudoiNoHiroba: true,
    amenities: {
      diaperChanging: "unknown",
      nursingRoom: "available",
      parking: "unknown",
    },
    lat: 36.2332,
    lng: 137.9823,
    recommendedRank: 5,
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5, 6],
      defaultWindow: { openMinutes: 750, closeMinutes: 1110 },
      dayWindows: { "6": { openMinutes: 510, closeMinutes: 1110 } },
      tsudoiWindow: {
        openDays: [1, 2, 3, 4, 5],
        window: { openMinutes: 540, closeMinutes: 840 },
      },
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    searchText: "あがた児童センター つどいの広場 屋内 第三",
  },
  {
    id: "motomachi-jidokan",
    name: "元町児童館",
    venueType: "indoor",
    category: "jidokan_center",
    areaGroup: "central",
    district: "城東",
    ageSuitability: {
      infant: "conditional",
      preschool: "available",
      elementary: "available",
    },
    reservationStatus: "not_required",
    hasTsudoiNoHiroba: false,
    amenities: {
      diaperChanging: "unknown",
      nursingRoom: "unknown",
      parking: "unknown",
    },
    lat: 36.2438,
    lng: 137.9811,
    recommendedRank: 15,
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5, 6],
      defaultWindow: { openMinutes: 750, closeMinutes: 1110 },
      dayWindows: { "6": { openMinutes: 510, closeMinutes: 1110 } },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    searchText: "元町児童館 屋内 城東",
  },
  {
    id: "joyama-park",
    name: "城山公園",
    venueType: "outdoor",
    category: "park",
    areaGroup: "central",
    district: "城北",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    reservationStatus: "not_required",
    hasTsudoiNoHiroba: false,
    amenities: {
      diaperChanging: "unknown",
      nursingRoom: "unknown",
      parking: "available",
    },
    lat: 36.2482,
    lng: 137.9552,
    recommendedRank: 5,
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote: null,
    },
    searchText: "城山公園 屋外 城北 駐車場",
  },
];

describe("oyako-odekake-client strict filters and presets", () => {
  it("applies all 5 presets and detects active preset accurately", () => {
    expect(detectActiveOyakoPreset(createDefaultOyakoFilterCriteria())).toBe(
      "all",
    );

    const rainy = applyOyakoPreset("rainy_infant");
    expect(detectActiveOyakoPreset(rainy)).toBe("rainy_infant");
    expect(
      facilities
        .filter((f) => matchesOyakoFacilityFilter(f, rainy))
        .map((f) => f.id),
    ).toEqual(["chikuma-kodomo-plaza", "agata-jidokan-center"]);

    const sunny = applyOyakoPreset("sunny_outdoor");
    expect(detectActiveOyakoPreset(sunny)).toBe("sunny_outdoor");
    expect(
      facilities
        .filter((f) => matchesOyakoFacilityFilter(f, sunny))
        .map((f) => f.id),
    ).toEqual(["joyama-park"]);

    const elem = applyOyakoPreset("elementary");
    expect(detectActiveOyakoPreset(elem)).toBe("elementary");
    expect(
      facilities
        .filter((f) => matchesOyakoFacilityFilter(f, elem))
        .map((f) => f.id),
    ).toEqual(["agata-jidokan-center", "motomachi-jidokan", "joyama-park"]);

    const noPrep = applyOyakoPreset("no_prep");
    expect(detectActiveOyakoPreset(noPrep)).toBe("no_prep");
    expect(
      facilities
        .filter((f) => matchesOyakoFacilityFilter(f, noPrep))
        .map((f) => f.id),
    ).toEqual(["agata-jidokan-center", "motomachi-jidokan", "joyama-park"]);

    // Custom combination returns null active preset
    expect(
      detectActiveOyakoPreset({
        ...createDefaultOyakoFilterCriteria(),
        areaGroup: "central",
      }),
    ).toBeNull();
  });

  it("never treats unknown or conditional amenities/age/reservation as available", () => {
    const unknownAgeFacility: OyakoFilterableFacility = {
      ...facilities[2],
      id: "unknown-age",
      ageSuitability: {
        infant: "unknown",
        preschool: "unknown",
        elementary: "unknown",
      },
      reservationStatus: "unknown",
    };

    expect(
      matchesOyakoFacilityFilter(unknownAgeFacility, {
        ...createDefaultOyakoFilterCriteria(),
        ageBand: "infant",
      }),
    ).toBe(false);
    expect(
      matchesOyakoFacilityFilter(unknownAgeFacility, {
        ...createDefaultOyakoFilterCriteria(),
        noPrepOnly: true,
      }),
    ).toBe(false);

    // Diaper changing filter only matches chikuma-kodomo-plaza, excluding unknown
    expect(
      facilities
        .filter((f) =>
          matchesOyakoFacilityFilter(f, {
            ...createDefaultOyakoFilterCriteria(),
            requireDiaperChanging: true,
          }),
        )
        .map((f) => f.id),
    ).toEqual(["chikuma-kodomo-plaza"]);

    // Nursing room filter excludes unknown (motomachi, joyama)
    expect(
      facilities
        .filter((f) =>
          matchesOyakoFacilityFilter(f, {
            ...createDefaultOyakoFilterCriteria(),
            requireNursingRoom: true,
          }),
        )
        .map((f) => f.id),
    ).toEqual(["chikuma-kodomo-plaza", "agata-jidokan-center"]);

    // Parking filter excludes unknown (agata, motomachi)
    expect(
      facilities
        .filter((f) =>
          matchesOyakoFacilityFilter(f, {
            ...createDefaultOyakoFilterCriteria(),
            requireParking: true,
          }),
        )
        .map((f) => f.id),
    ).toEqual(["chikuma-kodomo-plaza", "joyama-park"]);

    // Keyword filter
    expect(
      facilities
        .filter((f) =>
          matchesOyakoFacilityFilter(f, {
            ...createDefaultOyakoFilterCriteria(),
            keyword: "つどい",
          }),
        )
        .map((f) => f.id),
    ).toEqual(["agata-jidokan-center"]);
  });

  it("sorts facilities by status, distance, and recommended order and formats search text/badges", () => {
    const evaluations = new Map<string, OyakoScheduleEvaluation>([
      [
        "chikuma-kodomo-plaza",
        {
          status: "closed_normal",
          label: "通常休館日（参考）",
          detailText: "",
          todayHoursText: null,
        },
      ],
      [
        "agata-jidokan-center",
        {
          status: "open_tsudoi",
          label: "つどいの広場 通常時間内（参考）",
          detailText: "",
          todayHoursText: null,
        },
      ],
      [
        "motomachi-jidokan",
        {
          status: "outside_hours",
          label: "本日通常開館日（時間外・参考）",
          detailText: "",
          todayHoursText: null,
        },
      ],
      [
        "joyama-park",
        {
          status: "outdoor_open",
          label: "終日開放（公園・参考）",
          detailText: "",
          todayHoursText: null,
        },
      ],
    ]);

    const sortedByAvail = [...facilities].sort((a, b) =>
      compareOyakoFacilities(a, b, "available_first", {
        evaluations,
        distanceMap: new Map(),
        hasUserLocation: false,
      }),
    );
    expect(sortedByAvail.map((f) => f.id)).toEqual([
      "agata-jidokan-center",
      "joyama-park",
      "motomachi-jidokan",
      "chikuma-kodomo-plaza",
    ]);

    const distanceMap = new Map([
      ["chikuma-kodomo-plaza", 2.5],
      ["agata-jidokan-center", 0.4],
      ["motomachi-jidokan", 1.2],
      ["joyama-park", 3.1],
    ]);
    const sortedByDist = [...facilities].sort((a, b) =>
      compareOyakoFacilities(a, b, "distance", {
        evaluations,
        distanceMap,
        hasUserLocation: true,
      }),
    );
    expect(sortedByDist.map((f) => f.id)).toEqual([
      "agata-jidokan-center",
      "motomachi-jidokan",
      "chikuma-kodomo-plaza",
      "joyama-park",
    ]);

    expect(formatOyakoDistanceBadge(0.45)).toBe("現在地から 約450m");
    expect(formatOyakoDistanceBadge(2.34)).toBe("現在地から 約2.3km");
    expect(haversineDistanceKm(36.23, 137.97, 36.23, 137.97)).toBeCloseTo(0, 5);

    const sampleFull: OyakoFacility = {
      id: "sample",
      sourceRecordId: "1",
      name: "テスト施設",
      venueType: "indoor",
      category: "kodomo_plaza",
      categoryLabel: "こどもプラザ",
      areaGroup: "central",
      district: "中央",
      address: "松本市中央1-1",
      phone: null,
      lat: 36.23,
      lng: 137.97,
      feeText: "無料",
      ageSuitability: {
        infant: "available",
        preschool: "available",
        elementary: "unavailable",
      },
      targetAgeSummary: "就学前",
      reservationStatus: "registration_required",
      reservationDetail: "LINE登録要",
      usageConditions: ["土足厳禁"],
      hasTsudoiNoHiroba: false,
      tsudoiScheduleText: null,
      amenities: {
        diaperChanging: { status: "available", detail: "ベビーベッド" },
        nursingRoom: { status: "unknown", detail: null },
        parking: { status: "unknown", detail: null },
      },
      normalScheduleText: "月〜金 8:30〜17:00",
      closedDaysText: "土日祝",
      temporaryClosureNotice: "保証しない",
      schedule: facilities[0].schedule,
      officialUrl: "https://example.com",
      sourceUpdatedAt: "2026-12-02",
      verifiedAt: "2026-12-02",
      recommendedRank: 1,
    };
    expect(buildOyakoSearchText(sampleFull, "市街地")).toContain("土足厳禁");
  });
});

describe("oyako-odekake-schedule evaluation", () => {
  const yoshikawaSchedule: OyakoFacility["schedule"] = {
    kind: "structured",
    openDays: [0, 2, 3, 4, 5, 6],
    defaultWindow: { openMinutes: 9 * 60, closeMinutes: 17 * 60 },
    tsudoiWindow: null,
    closedOnHolidays: false,
    mondayHolidayRule: "open_and_close_next_weekday",
    yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
  };

  it("evaluates weekday kodomo plaza, Yoshikawa Monday holiday shift, jidokan tsudoi, outdoor, and unknown schedules", () => {
    // 2026-12-02 (Wed) 10:00 JST = 01:00 UTC
    const wed1000 = new Date("2026-12-02T01:00:00Z");
    const chikumaWed = evaluateOyakoSchedule(
      facilities[0].schedule,
      wed1000,
      SAMPLE_HOLIDAYS,
    );
    expect(chikumaWed.status).toBe("open_normal");
    expect(chikumaWed.label).toBe("通常開館時間内（参考）");

    const agataWed = evaluateOyakoSchedule(
      facilities[1].schedule,
      wed1000,
      SAMPLE_HOLIDAYS,
    );
    expect(agataWed.status).toBe("open_tsudoi");
    expect(agataWed.label).toBe("つどいの広場 通常時間内（参考）");

    const motomachiWed = evaluateOyakoSchedule(
      facilities[2].schedule,
      wed1000,
      SAMPLE_HOLIDAYS,
    );
    expect(motomachiWed.status).toBe("outside_hours");
    expect(motomachiWed.label).toBe("本日通常開館日（時間外・参考）");

    // 2026-12-02 (Wed) 15:00 JST = 06:00 UTC -> jidokan normal open
    const wed1500 = new Date("2026-12-02T06:00:00Z");
    expect(
      evaluateOyakoSchedule(facilities[1].schedule, wed1500, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("open_normal");

    // 2026-12-05 (Sat) 10:00 JST = 01:00 UTC
    const sat1000 = new Date("2026-12-05T01:00:00Z");
    expect(
      evaluateOyakoSchedule(facilities[0].schedule, sat1000, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("closed_normal");
    expect(
      evaluateOyakoSchedule(facilities[1].schedule, sat1000, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("open_normal");
    expect(
      evaluateOyakoSchedule(yoshikawaSchedule, sat1000, SAMPLE_HOLIDAYS).status,
    ).toBe("open_normal");

    // 2026-12-06 (Sun) 10:00 JST = 01:00 UTC -> Yoshikawa open, jidokan closed
    const sun1000 = new Date("2026-12-06T01:00:00Z");
    expect(
      evaluateOyakoSchedule(yoshikawaSchedule, sun1000, SAMPLE_HOLIDAYS).status,
    ).toBe("open_normal");
    expect(
      evaluateOyakoSchedule(facilities[1].schedule, sun1000, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("closed_normal");

    // 2026-11-23 (Mon holiday) 10:00 JST -> Yoshikawa open (holiday shift), others closed
    const monHoliday = new Date("2026-11-23T01:00:00Z");
    expect(
      evaluateOyakoSchedule(yoshikawaSchedule, monHoliday, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("open_normal");
    expect(
      evaluateOyakoSchedule(facilities[0].schedule, monHoliday, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("closed_normal");

    // 2026-11-24 (Tue after Mon holiday) 10:00 JST -> Yoshikawa closed_normal
    const tueSubstitute = new Date("2026-11-24T01:00:00Z");
    const yoshikawaTue = evaluateOyakoSchedule(
      yoshikawaSchedule,
      tueSubstitute,
      SAMPLE_HOLIDAYS,
    );
    expect(yoshikawaTue.status).toBe("closed_normal");
    expect(yoshikawaTue.detailText).toContain("翌平日振替休館");

    // Golden week Mon+Tue+Wed holidays -> Thu 2026-05-07 substitute closed for Yoshikawa
    const thuAfterGw = new Date("2026-05-07T01:00:00Z");
    expect(
      evaluateOyakoSchedule(yoshikawaSchedule, thuAfterGw, SAMPLE_HOLIDAYS)
        .status,
    ).toBe("closed_normal");

    // Year-end 2026-12-30 -> closed_normal
    const yearEnd = new Date("2026-12-30T01:00:00Z");
    expect(
      evaluateOyakoSchedule(yoshikawaSchedule, yearEnd, SAMPLE_HOLIDAYS).status,
    ).toBe("closed_normal");

    // Outdoor park & unknown
    expect(
      evaluateOyakoSchedule(facilities[3].schedule, wed1000, SAMPLE_HOLIDAYS)
        .label,
    ).toBe("終日開放（公園・参考）");
    expect(
      evaluateOyakoSchedule(
        { kind: "unknown", note: null },
        wed1000,
        SAMPLE_HOLIDAYS,
      ).label,
    ).toBe("開館時間未確認");

    expect(formatOyakoMinutes(1440)).toBe("24:00");
    expect(
      buildTargetDateForOyakoPreset(wed1000, "saturday_10").toISOString(),
    ).toBe("2026-12-05T01:00:00.000Z");
  });
});
