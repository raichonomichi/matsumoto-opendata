import { z } from "zod";

export const venueTypes = ["indoor", "outdoor"] as const;
export const venueTypeSchema = z.enum(venueTypes);
export type VenueType = z.infer<typeof venueTypeSchema>;

export const facilityCategories = [
  "kodomo_plaza",
  "jidokan_center",
  "park",
] as const;
export const facilityCategorySchema = z.enum(facilityCategories);
export type FacilityCategory = z.infer<typeof facilityCategorySchema>;

export const oyakoAreaGroups = [
  "central",
  "north_east",
  "south",
  "west",
] as const;
export const oyakoAreaGroupSchema = z.enum(oyakoAreaGroups);
export type OyakoAreaGroup = z.infer<typeof oyakoAreaGroupSchema>;

export const ageSuitabilityStatuses = [
  "available",
  "conditional",
  "unavailable",
  "unknown",
] as const;
export const ageSuitabilityStatusSchema = z.enum(ageSuitabilityStatuses);
export type AgeSuitabilityStatus = z.infer<typeof ageSuitabilityStatusSchema>;

export const ageSuitabilitySchema = z.object({
  infant: ageSuitabilityStatusSchema,
  preschool: ageSuitabilityStatusSchema,
  elementary: ageSuitabilityStatusSchema,
});
export type AgeSuitability = z.infer<typeof ageSuitabilitySchema>;

export const reservationStatuses = [
  "not_required",
  "registration_required",
  "reservation_required",
  "conditional",
  "unknown",
] as const;
export const reservationStatusSchema = z.enum(reservationStatuses);
export type ReservationStatus = z.infer<typeof reservationStatusSchema>;

export const amenityStatuses = ["available", "unavailable", "unknown"] as const;
export const amenityStatusSchema = z.enum(amenityStatuses);
export type AmenityStatus = z.infer<typeof amenityStatusSchema>;

export const amenityEntrySchema = z
  .object({
    status: amenityStatusSchema,
    detail: z.string().min(1).nullable(),
  })
  .refine(
    (entry) =>
      entry.status !== "available" ||
      (entry.detail !== null && entry.detail.trim().length > 0),
    {
      message: "Confirmed available amenity must include detail evidence",
    },
  );
export type AmenityEntry = z.infer<typeof amenityEntrySchema>;

export const oyakoTimeWindowSchema = z
  .object({
    openMinutes: z.number().int().min(0).max(1440),
    closeMinutes: z.number().int().min(0).max(1440),
  })
  .refine((w) => w.openMinutes < w.closeMinutes, {
    message: "Time window must satisfy openMinutes < closeMinutes",
  });
export type OyakoTimeWindow = z.infer<typeof oyakoTimeWindowSchema>;

export const oyakoStructuredScheduleSchema = z.object({
  kind: z.literal("structured"),
  openDays: z.array(z.number().int().min(0).max(6)).min(1),
  defaultWindow: oyakoTimeWindowSchema,
  dayWindows: z.record(z.string(), oyakoTimeWindowSchema).optional(),
  tsudoiWindow: z
    .object({
      openDays: z.array(z.number().int().min(0).max(6)).min(1),
      window: oyakoTimeWindowSchema,
    })
    .nullable()
    .default(null),
  closedOnHolidays: z.boolean().default(true),
  mondayHolidayRule: z
    .enum(["none", "open_and_close_next_weekday"])
    .default("none"),
  yearEndClosed: z
    .object({
      startMmdd: z.string().regex(/^\d{2}-\d{2}$/),
      endMmdd: z.string().regex(/^\d{2}-\d{2}$/),
    })
    .nullable()
    .default(null),
});
export type OyakoStructuredSchedule = z.infer<
  typeof oyakoStructuredScheduleSchema
>;

export const oyakoScheduleSchema = z.discriminatedUnion("kind", [
  oyakoStructuredScheduleSchema,
  z.object({
    kind: z.literal("outdoor_open"),
    subFacilityHoursNote: z.string().nullable().default(null),
  }),
  z.object({
    kind: z.literal("unknown"),
    note: z.string().nullable().default(null),
  }),
]);
export type OyakoSchedule = z.infer<typeof oyakoScheduleSchema>;

const ymdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const oyakoFacilitySchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]+$/, "id must be lowercase alphanumeric with hyphens"),
  sourceRecordId: z.string().min(1).nullable(),
  name: z.string().min(1),
  venueType: venueTypeSchema,
  category: facilityCategorySchema,
  categoryLabel: z.string().min(1),
  areaGroup: oyakoAreaGroupSchema,
  district: z.string().min(1),
  address: z.string().min(1),
  phone: z.string().nullable(),
  lat: z.number().min(35).max(37),
  lng: z.number().min(137).max(139),
  feeText: z.string().min(1),
  ageSuitability: ageSuitabilitySchema,
  targetAgeSummary: z.string().min(1),
  reservationStatus: reservationStatusSchema,
  reservationDetail: z.string().min(1),
  usageConditions: z.array(z.string().min(1)),
  hasTsudoiNoHiroba: z.boolean(),
  tsudoiScheduleText: z.string().nullable(),
  amenities: z.object({
    diaperChanging: amenityEntrySchema,
    nursingRoom: amenityEntrySchema,
    parking: amenityEntrySchema,
  }),
  normalScheduleText: z.string().min(1),
  closedDaysText: z.string().min(1),
  temporaryClosureNotice: z.string().min(1),
  schedule: oyakoScheduleSchema,
  officialUrl: z.url(),
  sourceUpdatedAt: ymdSchema.nullable(),
  verifiedAt: ymdSchema,
  recommendedRank: z.number().int().min(1).max(100),
});
export type OyakoFacility = z.infer<typeof oyakoFacilitySchema>;

export const oyakoDatasetSchema = z.object({
  version: z.literal("1.0"),
  generatedAt: ymdSchema,
  site: z.url(),
  notice: z.string().min(1),
  holidays: z.record(z.string(), z.string()),
  officialLinks: z.object({
    kosodateSpaces: z.url(),
    kodomoPlazaGuide: z.url(),
    kodomoPlazaLine: z.url(),
    jidokanList: z.url(),
    tsudoiList: z.url(),
    babyRestRoom: z.url(),
    cityParks: z.url(),
  }),
  sources: z.object({
    facilities: z.object({
      name: z.string().min(1),
      sourceUrl: z.url(),
      license: z.string().min(1),
      attribution: z.string().min(1),
    }),
    kosodateOfficial: z.object({
      name: z.string().min(1),
      sourceUrl: z.url(),
      license: z.string().min(1),
      attribution: z.string().min(1),
    }),
    holidays: z.object({
      name: z.string().min(1),
      sourceUrl: z.url(),
      license: z.string().min(1),
      attribution: z.string().min(1),
    }),
  }),
  counts: z.object({
    total: z.number().int().positive(),
    indoor: z.number().int().nonnegative(),
    outdoor: z.number().int().nonnegative(),
    kodomoPlaza: z.number().int().nonnegative(),
    jidokanCenter: z.number().int().nonnegative(),
    park: z.number().int().nonnegative(),
    tsudoiSupported: z.number().int().nonnegative(),
  }),
  count: z.number().int().positive(),
  facilities: z.array(oyakoFacilitySchema).min(1),
});
export type OyakoDataset = z.infer<typeof oyakoDatasetSchema>;
