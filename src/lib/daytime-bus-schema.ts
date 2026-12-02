import { z } from "zod";
import {
  gtfsFeedIdSchema,
  gtfsFeedMetaSchema,
  lastBusServiceSchema,
} from "./last-bus-schema";

export const DAYTIME_FLAG_CAN_BOARD = 1;
export const DAYTIME_FLAG_CAN_ALIGHT = 2;

const ymdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

const hexColorSchema = z
  .string()
  .regex(/^[0-9A-Fa-f]{6}$/, "Color must be 6-digit hex without #");

export const facilityCategorySchema = z.enum(["medical", "shopping"]);
export type FacilityCategory = z.infer<typeof facilityCategorySchema>;

export const daytimeBusStopSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  routeIndices: z.array(z.number().int().min(0)).min(1),
});
export type DaytimeBusStop = z.infer<typeof daytimeBusStopSchema>;

export const daytimeBusRouteSchema = z.object({
  key: z.string().min(1),
  feedId: gtfsFeedIdSchema,
  feedLabel: z.string().min(1),
  routeId: z.string().min(1),
  name: z.string().min(1),
  color: hexColorSchema,
  textColor: hexColorSchema,
  isCircular: z.boolean(),
  timetablePdfUrl: z.url(),
  stopIndices: z.array(z.number().int().min(0)).min(1),
});
export type DaytimeBusRoute = z.infer<typeof daytimeBusRouteSchema>;

/**
 * [stopIdx, arrivalMinutes, departureMinutes, headsignIdx, platformCodeIdx, flags]
 * flags: bit0 (1) = canBoard (pickup_type !== "1" && not terminal),
 *        bit1 (2) = canAlight (drop_off_type !== "1" && not origin)
 */
export const daytimeStopTimeTupleSchema = z.tuple([
  z.number().int().min(0),
  z.number().int().min(0).max(2000),
  z.number().int().min(0).max(2000),
  z.number().int().min(0),
  z.number().int().min(0),
  z.number().int().min(0).max(3),
]);
export type DaytimeStopTimeTuple = z.infer<typeof daytimeStopTimeTupleSchema>;

export const daytimeBusTripSchema = z.object({
  id: z.string().min(1),
  routeIndex: z.number().int().min(0),
  serviceIndex: z.number().int().min(0),
  headsignIndex: z.number().int().min(0),
  stops: z.array(daytimeStopTimeTupleSchema).min(2),
});
export type DaytimeBusTrip = z.infer<typeof daytimeBusTripSchema>;

export const mhlwVerificationSchema = z.object({
  facilityId: z.string().regex(/^\d+$/),
  sourceFile: z.string().min(1),
  verifiedAt: ymdSchema,
  matchedOfficialName: z.string().min(1),
  matchedAddress: z.string().min(1),
});
export type MhlwVerification = z.infer<typeof mhlwVerificationSchema>;

export const daytimeFacilitySchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]+$/, "id must be lowercase alphanumeric with hyphens"),
  name: z.string().min(1),
  officialName: z.string().min(1),
  category: facilityCategorySchema,
  categoryLabel: z.string().min(1),
  areaLabel: z.string().min(1),
  address: z.string().min(1),
  officialUrl: z.url(),
  officialUrlLabel: z.string().min(1),
  mhlwVerification: mhlwVerificationSchema.nullable(),
  hoursNotice: z.string().min(1),
  nearestStopIndices: z.array(z.number().int().min(0)).min(1),
  nearestStopNames: z.array(z.string().min(1)).min(1),
  walkingAccessBasis: z.string().min(1),
});
export type DaytimeFacility = z.infer<typeof daytimeFacilitySchema>;

export const uncoveredRouteSchema = z.object({
  key: z.string().min(1),
  feedId: gtfsFeedIdSchema,
  feedLabel: z.string().min(1),
  routeId: z.string().min(1),
  name: z.string().min(1),
  timetableInfoUrl: z.url(),
});
export type UncoveredRoute = z.infer<typeof uncoveredRouteSchema>;

export const nonGtfsTransitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  categoryLabel: z.string().min(1),
  description: z.string().min(1),
  officialUrl: z.url(),
});
export type NonGtfsTransit = z.infer<typeof nonGtfsTransitSchema>;

export const daytimeBusDatasetSchema = z.object({
  version: z.literal("1.0"),
  generatedAt: ymdSchema,
  site: z.url(),
  notice: z.string().min(1),
  outOfScopeNotice: z.string().min(1),
  officialLinks: z.object({
    matsumotoRouteAndTimetable: z.url(),
    alpicoServiceAlerts: z.url(),
    guruttoBusLocation: z.url(),
    matsumotoGtfsPage: z.url(),
    mhlwOpenDataPage: z.url(),
  }),
  sources: z.object({
    gtfs: z.object({
      name: z.string().min(1),
      sourceUrl: z.url(),
      license: z.string().min(1),
      attribution: z.string().min(1),
      feeds: z.array(gtfsFeedMetaSchema).min(2),
    }),
    mhlw: z.object({
      name: z.string().min(1),
      sourceUrl: z.url(),
      license: z.string().min(1),
      attribution: z.string().min(1),
      snapshotDate: ymdSchema,
      verifiedCount: z.number().int().min(1),
    }),
  }),
  stats: z.object({
    pilotRouteCount: z.number().int().positive(),
    uncoveredRouteCount: z.number().int().nonnegative(),
    pilotStopCount: z.number().int().positive(),
    uncoveredStopCount: z.number().int().nonnegative(),
    tripCount: z.number().int().positive(),
    facilityCount: z.number().int().positive(),
    medicalFacilityCount: z.number().int().positive(),
    shoppingFacilityCount: z.number().int().positive(),
  }),
  popularOriginStopIndices: z.array(z.number().int().min(0)).min(1),
  stops: z.array(daytimeBusStopSchema).min(1),
  routes: z.array(daytimeBusRouteSchema).min(1),
  services: z.array(lastBusServiceSchema).min(1),
  headsigns: z.array(z.string().min(1)).min(1),
  platformCodes: z.array(z.string()).min(1),
  trips: z.array(daytimeBusTripSchema).min(1),
  facilities: z.array(daytimeFacilitySchema).min(1),
  uncoveredRoutes: z.array(uncoveredRouteSchema),
  uncoveredStops: z.record(z.string(), z.array(z.string().min(1)).min(1)),
  nonGtfsTransit: z.array(nonGtfsTransitSchema).min(1),
});
export type DaytimeBusDataset = z.infer<typeof daytimeBusDatasetSchema>;
