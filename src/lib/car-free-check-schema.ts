import { z } from "zod";
import { AREA_CATEGORY_IDS } from "./area-compare-schema";

const ymdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

const minuteSchema = z.number().int().min(0).max(2000).nullable();

export const carFreeStopStatsSchema = z
  .object({
    name: z.string().min(1),
    routeCount: z.number().int().min(1),
    routeNames: z.array(z.string().min(1)).min(1),
    hasStationDirect: z.boolean(),
    // 日中往復案内の収録範囲をページ生成時に照合する。
    daytimeCovered: z.boolean().optional(),
    runsEveryWeekday: z.boolean(),
    isWeekdayLimited: z.boolean(),
    weekdayOneWayTrips: z.number().nonnegative(),
    weekdayMorningOneWayTrips: z.number().nonnegative(),
    weekdayDaytimeOneWayTrips: z.number().nonnegative(),
    saturdayOneWayTrips: z.number().nonnegative(),
    sundayOneWayTrips: z.number().nonnegative(),
    weekdayLastReturnArrivalMin: minuteSchema,
    weekdayLastReturnStationDepMin: minuteSchema,
    weekdayLastDepartureMin: minuteSchema,
    saturdayLastReturnStationDepMin: minuteSchema,
    saturdayLastReturnArrivalMin: minuteSchema,
    saturdayLastDepartureMin: minuteSchema,
    sundayLastReturnStationDepMin: minuteSchema,
    sundayLastReturnArrivalMin: minuteSchema,
    sundayLastDepartureMin: minuteSchema,
  })
  .superRefine((val, ctx) => {
    if (
      (val.weekdayLastReturnArrivalMin === null) !==
      (val.weekdayLastReturnStationDepMin === null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `Stop "${val.name}" must provide both weekdayLastReturnArrivalMin and weekdayLastReturnStationDepMin or neither`,
      });
    }
    if (
      val.weekdayLastReturnArrivalMin !== null &&
      val.weekdayLastReturnStationDepMin !== null &&
      val.weekdayLastReturnArrivalMin < val.weekdayLastReturnStationDepMin
    ) {
      ctx.addIssue({
        code: "custom",
        message: `Stop "${val.name}" return arrival (${val.weekdayLastReturnArrivalMin}) < station departure (${val.weekdayLastReturnStationDepMin})`,
      });
    }
  });

export type CarFreeStopStats = z.infer<typeof carFreeStopStatsSchema>;

export const carFreeDistrictStationSchema = z.object({
  name: z.string().min(1),
  lines: z.array(z.string().min(1)).min(1),
  operators: z.array(z.string().min(1)).min(1),
});

export type CarFreeDistrictStation = z.infer<
  typeof carFreeDistrictStationSchema
>;

export const carFreeDistrictRecordSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    code: z.number().int().min(1).max(35),
    name: z.string().min(1),
    displayName: z.string().min(1),
    blockName: z.string().min(1),
    areaType: z.enum(AREA_CATEGORY_IDS),
    areaTypeLabel: z.string().min(1),
    landmark: z.string().min(1),
    stations: z.array(carFreeDistrictStationSchema),
    stopCount: z.number().int().nonnegative(),
    routeCount: z.number().int().nonnegative(),
    everyWeekdayStopCount: z.number().int().nonnegative(),
    weekdayLimitedStopCount: z.number().int().nonnegative(),
    saturdayStopCount: z.number().int().nonnegative(),
    sundayStopCount: z.number().int().nonnegative(),
    stops: z.array(carFreeStopStatsSchema),
    officialLinks: z.object({
      chikuInfoUrl: z.url(),
      hazardMapPageUrl: z.url(),
    }),
  })
  .superRefine((val, ctx) => {
    if (val.stopCount !== val.stops.length) {
      ctx.addIssue({
        code: "custom",
        message: `District "${val.name}" stopCount (${val.stopCount}) !== stops.length (${val.stops.length})`,
      });
    }
    for (const [label, count] of [
      ["everyWeekdayStopCount", val.everyWeekdayStopCount],
      ["weekdayLimitedStopCount", val.weekdayLimitedStopCount],
      ["saturdayStopCount", val.saturdayStopCount],
      ["sundayStopCount", val.sundayStopCount],
    ] as const) {
      if (count > val.stopCount) {
        ctx.addIssue({
          code: "custom",
          message: `District "${val.name}" ${label} (${count}) > stopCount (${val.stopCount})`,
        });
      }
    }
  });

export type CarFreeDistrictRecord = z.infer<typeof carFreeDistrictRecordSchema>;

export const carFreeDatasetSchema = z
  .object({
    version: z.literal("1.0"),
    generatedAt: ymdSchema,
    site: z.url(),
    representativeWeek: z.object({
      startDate: ymdSchema,
      endDate: ymdSchema,
    }),
    periods: z.object({
      gtfsValidFrom: ymdSchema,
      gtfsValidUntil: ymdSchema,
      railwayYear: z.string().min(1),
    }),
    stats: z.object({
      districtCount: z.literal(35),
      mappedStopCount: z.number().int().positive(),
      routeCount: z.number().int().positive(),
      railStationCount: z.number().int().positive(),
      noSundayStopCount: z.number().int().nonnegative(),
      noWeekendStopCount: z.number().int().nonnegative(),
      weekdayLimitedStopCount: z.number().int().nonnegative(),
    }),
    coverageNotes: z.array(z.string().min(1)).min(3),
    districts: z.array(carFreeDistrictRecordSchema).length(35),
  })
  .superRefine((dataset, ctx) => {
    const seenIds = new Set<string>();
    const seenCodes = new Set<number>();
    const seenNames = new Set<string>();
    let totalStops = 0;
    let totalNoSunday = 0;
    let totalLimited = 0;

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

      totalStops += d.stopCount;
      totalNoSunday += d.stopCount - d.sundayStopCount;
      totalLimited += d.weekdayLimitedStopCount;
    }

    if (totalStops !== dataset.stats.mappedStopCount) {
      ctx.addIssue({
        code: "custom",
        message: `stats.mappedStopCount (${dataset.stats.mappedStopCount}) !== sum (${totalStops})`,
      });
    }
    if (totalNoSunday !== dataset.stats.noSundayStopCount) {
      ctx.addIssue({
        code: "custom",
        message: `stats.noSundayStopCount (${dataset.stats.noSundayStopCount}) !== sum (${totalNoSunday})`,
      });
    }
    if (totalLimited !== dataset.stats.weekdayLimitedStopCount) {
      ctx.addIssue({
        code: "custom",
        message: `stats.weekdayLimitedStopCount (${dataset.stats.weekdayLimitedStopCount}) !== sum (${totalLimited})`,
      });
    }
  });

export type CarFreeDataset = z.infer<typeof carFreeDatasetSchema>;
