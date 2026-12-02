import { z } from "zod";

export const AREA_BLOCK_IDS = [
  "fukashi-naka",
  "fukashi-kita",
  "fukashi-minami",
  "higashiyama",
  "nanbu",
  "kasei",
  "seibu",
] as const;

export type AreaBlockId = (typeof AREA_BLOCK_IDS)[number];

export const AREA_CATEGORY_IDS = ["central", "suburban", "mountain"] as const;

export type AreaCategoryId = (typeof AREA_CATEGORY_IDS)[number];

export const MIGRATION_PORTAL_AREA_IDS = [
  "former-matsumoto",
  "hata-azusagawa",
  "shiga",
  "azumi-nagawa",
] as const;

export type MigrationPortalAreaId = (typeof MIGRATION_PORTAL_AREA_IDS)[number];

export const districtStationSchema = z.object({
  name: z.string().min(1),
  lines: z.array(z.string().min(1)).min(1),
  operators: z.array(z.string().min(1)).min(1),
  boundaryNote: z.string().nullable(),
});

export type DistrictStation = z.infer<typeof districtStationSchema>;

export const districtBusStopSchema = z.object({
  name: z.string().min(1),
  routeCount: z.number().int().nonnegative(),
  routes: z.array(z.string().min(1)),
});

export type DistrictBusStop = z.infer<typeof districtBusStopSchema>;

export const facilitySummarySchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  address: z.string().min(1),
  hoursSummary: z.string().nullable(),
});

export type FacilitySummary = z.infer<typeof facilitySummarySchema>;

export const districtPopulationSchema = z
  .object({
    snapshotYm: z.string().regex(/^\d{4}-\d{2}$/),
    asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    households: z.number().int().positive(),
    total: z.number().int().positive(),
    male: z.number().int().nonnegative(),
    female: z.number().int().nonnegative(),
    avgHouseholdSize: z.number().positive(),
    chokaiCount: z.number().int().positive(),
    chokaiNames: z.array(z.string().min(1)).min(1),
    ageGroups: z.object({
      youth0to14: z.number().int().nonnegative(),
      youthPct: z.number().min(0).max(100),
      working15to64: z.number().int().nonnegative(),
      workingPct: z.number().min(0).max(100),
      elderly65Plus: z.number().int().nonnegative(),
      elderlyPct: z.number().min(0).max(100),
    }),
  })
  .superRefine((val, ctx) => {
    if (val.male + val.female !== val.total) {
      ctx.addIssue({
        code: "custom",
        message: `male (${val.male}) + female (${val.female}) !== total (${val.total})`,
      });
    }
    const ageSum =
      val.ageGroups.youth0to14 +
      val.ageGroups.working15to64 +
      val.ageGroups.elderly65Plus;
    if (ageSum !== val.total) {
      ctx.addIssue({
        code: "custom",
        message: `age group sum (${ageSum}) !== total (${val.total})`,
      });
    }
  });

export type DistrictPopulation = z.infer<typeof districtPopulationSchema>;

export const districtAreaReferenceSchema = z
  .object({
    status: z.enum(["available", "aggregated"]),
    areaKm2: z.number().positive().nullable(),
    densityPerKm2: z.number().positive().nullable(),
    asOfYear: z.number().int().min(2000).max(2035).nullable(),
    note: z.string().min(1),
  })
  .superRefine((val, ctx) => {
    if (
      val.status === "available" &&
      (val.areaKm2 === null || val.densityPerKm2 === null)
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "available areaReference must provide areaKm2 and densityPerKm2",
      });
    }
    if (
      val.status === "aggregated" &&
      (val.areaKm2 !== null || val.densityPerKm2 !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "aggregated areaReference must keep areaKm2 and densityPerKm2 as null",
      });
    }
  });

export type DistrictAreaReference = z.infer<typeof districtAreaReferenceSchema>;

export const districtTransitSchema = z.object({
  stations: z.array(districtStationSchema),
  busStopCount: z.number().int().nonnegative(),
  busRouteCount: z.number().int().nonnegative(),
  busRoutes: z.array(z.string().min(1)),
  busStops: z.array(districtBusStopSchema),
  railCoverageNote: z.string().nullable(),
  busCoverageNote: z.string().nullable(),
});

export type DistrictTransit = z.infer<typeof districtTransitSchema>;

export const districtFacilitiesSchema = z.object({
  counts: z.object({
    libraries: z.number().int().nonnegative(),
    kominkan: z.number().int().nonnegative(),
    welfarePlazas: z.number().int().nonnegative(),
    branchOffices: z.number().int().nonnegative(),
    elementarySchools: z.number().int().nonnegative(),
    juniorHighSchools: z.number().int().nonnegative(),
    childCenters: z.number().int().nonnegative(),
    culturalMuseums: z.number().int().nonnegative(),
    sportsFacilities: z.number().int().nonnegative(),
    parks: z.number().int().nonnegative(),
  }),
  items: z.object({
    libraries: z.array(facilitySummarySchema),
    kominkan: z.array(facilitySummarySchema),
    welfarePlazas: z.array(facilitySummarySchema),
    branchOffices: z.array(facilitySummarySchema),
    schools: z.array(facilitySummarySchema),
    culturalSports: z.array(facilitySummarySchema),
    parksSample: z.array(z.string().min(1)),
  }),
});

export type DistrictFacilities = z.infer<typeof districtFacilitiesSchema>;

export const districtOfficialLinksSchema = z.object({
  chikuInfoUrl: z.url(),
  hazardMapPageUrl: z.url(),
  hazardMapPdfs: z
    .array(
      z.object({
        label: z.string().min(1),
        url: z.url(),
      }),
    )
    .min(1),
  disasterKarteUrl: z.url(),
  disasterKarteExtraUrl: z.url().nullable(),
  digitalMapUrl: z.url(),
  migrationAreaUrl: z.url(),
  migrationConsultUrl: z.url(),
});

export type DistrictOfficialLinks = z.infer<typeof districtOfficialLinksSchema>;

export const districtRecordSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  code: z.number().int().min(1).max(35),
  name: z.string().min(1),
  displayName: z.string().min(1),
  blockId: z.enum(AREA_BLOCK_IDS),
  blockName: z.string().min(1),
  areaType: z.enum(AREA_CATEGORY_IDS),
  areaTypeLabel: z.string().min(1),
  migrationPortalArea: z.object({
    id: z.enum(MIGRATION_PORTAL_AREA_IDS),
    label: z.string().min(1),
    url: z.url(),
  }),
  population: districtPopulationSchema,
  areaReference: districtAreaReferenceSchema,
  transit: districtTransitSchema,
  facilities: districtFacilitiesSchema,
  officialLinks: districtOfficialLinksSchema,
});

export type DistrictRecord = z.infer<typeof districtRecordSchema>;

export const comparisonPresetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
  description: z.string().min(1),
  districtAId: z.string().regex(/^[a-z0-9-]+$/),
  districtBId: z.string().regex(/^[a-z0-9-]+$/),
});

export type ComparisonPreset = z.infer<typeof comparisonPresetSchema>;

export const areaCompareDatasetSchema = z
  .object({
    version: z.literal("1.0"),
    generatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    site: z.url(),
    periods: z.object({
      populationYm: z.string().regex(/^\d{4}-\d{2}$/),
      populationAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      areaAsOfYear: z.number().int().min(2000).max(2035),
      facilitiesPublishedAt: z.string().min(1),
      gtfsValidFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      gtfsValidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      railwayYear: z.string().min(1),
    }),
    cityTotals: z.object({
      districtCount: z.number().int().positive(),
      populationTotal: z.number().int().positive(),
      householdsTotal: z.number().int().positive(),
      chokaiTotal: z.number().int().positive(),
      centralAreaCombinedKm2: z.number().positive(),
      stationCount: z.number().int().positive(),
      mappedBusStopCount: z.number().int().positive(),
      librariesTotal: z.number().int().positive(),
      kominkanTotal: z.number().int().positive(),
    }),
    coverageNotes: z.array(z.string().min(1)).min(4),
    officialLinks: z.object({
      migrationPortal: z.url(),
      migrationConsult: z.url(),
      migrationFaq: z.url(),
      chikuInfoTop: z.url(),
      hazardMapTop: z.url(),
      disasterKarteTop: z.url(),
      digitalMap: z.url(),
      schoolDistrictData: z.url(),
    }),
    presets: z.array(comparisonPresetSchema).min(3),
    districts: z.array(districtRecordSchema).length(35),
  })
  .superRefine((dataset, ctx) => {
    const seenIds = new Set<string>();
    const seenCodes = new Set<number>();
    const seenNames = new Set<string>();
    let popSum = 0;
    let hhSum = 0;
    let chokaiSum = 0;
    let libSum = 0;
    let kominkanSum = 0;

    for (const d of dataset.districts) {
      if (seenIds.has(d.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate id: ${d.id}` });
      }
      if (seenCodes.has(d.code)) {
        ctx.addIssue({ code: "custom", message: `Duplicate code: ${d.code}` });
      }
      if (seenNames.has(d.name)) {
        ctx.addIssue({ code: "custom", message: `Duplicate name: ${d.name}` });
      }
      seenIds.add(d.id);
      seenCodes.add(d.code);
      seenNames.add(d.name);

      if (d.population.snapshotYm !== dataset.periods.populationYm) {
        ctx.addIssue({
          code: "custom",
          message: `District ${d.name} snapshotYm mismatch`,
        });
      }
      if (d.transit.busStopCount !== d.transit.busStops.length) {
        ctx.addIssue({
          code: "custom",
          message: `District ${d.name} busStopCount mismatch`,
        });
      }
      if (d.transit.busRouteCount !== d.transit.busRoutes.length) {
        ctx.addIssue({
          code: "custom",
          message: `District ${d.name} busRouteCount mismatch`,
        });
      }

      popSum += d.population.total;
      hhSum += d.population.households;
      chokaiSum += d.population.chokaiCount;
      libSum += d.facilities.counts.libraries;
      kominkanSum += d.facilities.counts.kominkan;
    }

    if (popSum !== dataset.cityTotals.populationTotal) {
      ctx.addIssue({
        code: "custom",
        message: `cityTotals.populationTotal mismatch (${popSum} !== ${dataset.cityTotals.populationTotal})`,
      });
    }
    if (hhSum !== dataset.cityTotals.householdsTotal) {
      ctx.addIssue({
        code: "custom",
        message: `cityTotals.householdsTotal mismatch (${hhSum} !== ${dataset.cityTotals.householdsTotal})`,
      });
    }
    if (chokaiSum !== dataset.cityTotals.chokaiTotal) {
      ctx.addIssue({
        code: "custom",
        message: `cityTotals.chokaiTotal mismatch (${chokaiSum} !== ${dataset.cityTotals.chokaiTotal})`,
      });
    }
    if (libSum !== dataset.cityTotals.librariesTotal) {
      ctx.addIssue({
        code: "custom",
        message: `cityTotals.librariesTotal mismatch (${libSum} !== ${dataset.cityTotals.librariesTotal})`,
      });
    }
    if (kominkanSum !== dataset.cityTotals.kominkanTotal) {
      ctx.addIssue({
        code: "custom",
        message: `cityTotals.kominkanTotal mismatch (${kominkanSum} !== ${dataset.cityTotals.kominkanTotal})`,
      });
    }

    for (const preset of dataset.presets) {
      if (!seenIds.has(preset.districtAId)) {
        ctx.addIssue({
          code: "custom",
          message: `Preset ${preset.id} unknown districtAId ${preset.districtAId}`,
        });
      }
      if (!seenIds.has(preset.districtBId)) {
        ctx.addIssue({
          code: "custom",
          message: `Preset ${preset.id} unknown districtBId ${preset.districtBId}`,
        });
      }
    }
  });

export type AreaCompareDataset = z.infer<typeof areaCompareDatasetSchema>;
