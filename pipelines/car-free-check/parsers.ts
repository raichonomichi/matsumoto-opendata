import { getDistrictLandmark } from "../../src/lib/area-compare-landmarks";
import type { AreaCompareDataset } from "../../src/lib/area-compare-schema";
import {
  type CarFreeDataset,
  type CarFreeDistrictRecord,
  type CarFreeStopStats,
  carFreeDatasetSchema,
} from "../../src/lib/car-free-check-schema";
import type { GtfsFeedId } from "../../src/lib/last-bus-schema";
import { parseCsvRows } from "../csv";
import { MATSUMOTO_STATION_STOP_NAMES } from "../last-bus/curation";
import { parseTimeToMinutes } from "../last-bus/parsers";

export interface RawCarFreeGtfsFeedFiles {
  readonly feedId: GtfsFeedId;
  readonly feedInfoCsv: string;
  readonly routesCsv: string;
  readonly stopsCsv: string;
  readonly tripsCsv: string;
  readonly calendarCsv: string;
  readonly calendarDatesCsv?: string;
  readonly stopTimesCsv: string;
}

export interface ParsedCarFreeGtfsFeed {
  readonly feedId: GtfsFeedId;
  readonly validFrom: string;
  readonly validUntil: string;
  readonly routesById: Map<string, { routeId: string; name: string }>;
  readonly stopsById: Map<string, { stopId: string; stopName: string }>;
  readonly trips: {
    tripId: string;
    routeId: string;
    serviceId: string;
    headsign: string;
    directionId: string;
  }[];
  readonly calendarsById: Map<
    string,
    {
      serviceId: string;
      weekdayMask: number;
      startDate: string;
      endDate: string;
      addedDates: Set<string>;
      removedDates: Set<string>;
    }
  >;
  readonly stopTimesByTrip: Map<
    string,
    {
      stopId: string;
      stopSequence: number;
      arrivalMinutes: number;
      departureMinutes: number;
      pickupType: string;
      dropOffType: string;
    }[]
  >;
}

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface RepresentativeDaySpec {
  readonly key: DayKey;
  readonly ymd: string;
  readonly bitIndex: number;
  readonly isWeekday: boolean;
}

export interface RepresentativeWeek {
  readonly startDate: string;
  readonly endDate: string;
  readonly days: readonly RepresentativeDaySpec[];
}

const STATION_STOP_SET = new Set<string>(MATSUMOTO_STATION_STOP_NAMES);

const DAY_DEFS: readonly {
  key: DayKey;
  bitIndex: number;
  isWeekday: boolean;
}[] = [
  { key: "mon", bitIndex: 0, isWeekday: true },
  { key: "tue", bitIndex: 1, isWeekday: true },
  { key: "wed", bitIndex: 2, isWeekday: true },
  { key: "thu", bitIndex: 3, isWeekday: true },
  { key: "fri", bitIndex: 4, isWeekday: true },
  { key: "sat", bitIndex: 5, isWeekday: false },
  { key: "sun", bitIndex: 6, isWeekday: false },
];

function normalizeDate(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  return null;
}

function parseYmdUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split("-").map((n) => Number.parseInt(n, 10));
  return Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

function formatUtcMsToYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, days: number): string {
  return formatUtcMsToYmd(parseYmdUtcMs(ymd) + days * 86_400_000);
}

function getMondayBasedWeekday(ymd: string): number {
  const jsDay = new Date(parseYmdUtcMs(ymd)).getUTCDay();
  return (jsDay + 6) % 7;
}

function isSeasonalHolidayWindow(ymd: string): boolean {
  const mmdd = ymd.slice(5);
  return (
    (mmdd >= "12-28" && mmdd <= "12-31") ||
    (mmdd >= "01-01" && mmdd <= "01-05") ||
    (mmdd >= "08-12" && mmdd <= "08-17") ||
    (mmdd >= "04-29" && mmdd <= "05-06")
  );
}

/**
 * フィード有効期間内から祝日・大型連休・年末年始を避けた代表1週間（月〜日）を選ぶ。
 */
export function selectRepresentativeWeek(
  validFrom: string,
  validUntil: string,
): RepresentativeWeek {
  const buildFromMonday = (mondayYmd: string): RepresentativeWeek => ({
    startDate: mondayYmd,
    endDate: addDaysYmd(mondayYmd, 6),
    days: DAY_DEFS.map((d) => ({
      ...d,
      ymd: addDaysYmd(mondayYmd, d.bitIndex),
    })),
  });

  // 2026-10-05（月）〜 2026-10-11（日）は祝日のない通常週
  const preferred = "2026-10-05";
  if (preferred >= validFrom && addDaysYmd(preferred, 6) <= validUntil) {
    return buildFromMonday(preferred);
  }

  const startOffsetToMonday = (7 - getMondayBasedWeekday(validFrom)) % 7;
  let cursor = addDaysYmd(validFrom, startOffsetToMonday);
  let fallbackMonday: string | null = null;

  while (addDaysYmd(cursor, 6) <= validUntil) {
    if (fallbackMonday === null) {
      fallbackMonday = cursor;
    }
    const weekDates = DAY_DEFS.map((d) => addDaysYmd(cursor, d.bitIndex));
    if (!weekDates.some(isSeasonalHolidayWindow)) {
      return buildFromMonday(cursor);
    }
    cursor = addDaysYmd(cursor, 7);
  }

  if (fallbackMonday !== null) {
    return buildFromMonday(fallbackMonday);
  }

  return buildFromMonday(validFrom);
}

function computeWeekdayMask(row: Record<string, string>): number {
  const cols = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ] as const;
  let mask = 0;
  for (let i = 0; i < cols.length; i++) {
    if (row[cols[i]] === "1") {
      mask |= 1 << i;
    }
  }
  return mask;
}

/**
 * 生 GTFS-JP CSV を車なし診断集計向けの中間構造へパースする。
 */
export function parseRawCarFreeGtfsFeed(
  files: RawCarFreeGtfsFeedFiles,
): ParsedCarFreeGtfsFeed {
  const feedInfo = parseCsvRows(files.feedInfoCsv)[0] ?? {};
  const validFrom = normalizeDate(feedInfo.feed_start_date) ?? "2026-08-01";
  const validUntil = normalizeDate(feedInfo.feed_end_date) ?? "2028-03-31";

  const routesById = new Map<string, { routeId: string; name: string }>();
  for (const r of parseCsvRows(files.routesCsv)) {
    if (!r.route_id) continue;
    routesById.set(r.route_id, {
      routeId: r.route_id,
      name:
        (r.route_long_name || r.route_short_name || r.route_id).trim() ||
        r.route_id,
    });
  }

  const stopsById = new Map<string, { stopId: string; stopName: string }>();
  for (const s of parseCsvRows(files.stopsCsv)) {
    if (!s.stop_id || !s.stop_name) continue;
    stopsById.set(s.stop_id, {
      stopId: s.stop_id,
      stopName: s.stop_name.trim(),
    });
  }

  const trips = parseCsvRows(files.tripsCsv)
    .filter((t) => t.trip_id && t.route_id && t.service_id)
    .map((t) => ({
      tripId: t.trip_id,
      routeId: t.route_id,
      serviceId: t.service_id,
      headsign: (t.trip_headsign ?? "").trim(),
      directionId: (t.direction_id ?? "").trim(),
    }));

  const exceptionsByService = new Map<
    string,
    { added: Set<string>; removed: Set<string> }
  >();
  if (files.calendarDatesCsv) {
    for (const cd of parseCsvRows(files.calendarDatesCsv)) {
      const date = normalizeDate(cd.date);
      if (!cd.service_id || !date) continue;
      let bucket = exceptionsByService.get(cd.service_id);
      if (!bucket) {
        bucket = { added: new Set<string>(), removed: new Set<string>() };
        exceptionsByService.set(cd.service_id, bucket);
      }
      if (cd.exception_type === "1") {
        bucket.added.add(date);
      } else if (cd.exception_type === "2") {
        bucket.removed.add(date);
      }
    }
  }

  const calendarsById = new Map<
    string,
    {
      serviceId: string;
      weekdayMask: number;
      startDate: string;
      endDate: string;
      addedDates: Set<string>;
      removedDates: Set<string>;
    }
  >();

  for (const c of parseCsvRows(files.calendarCsv)) {
    if (!c.service_id) continue;
    const ex = exceptionsByService.get(c.service_id);
    calendarsById.set(c.service_id, {
      serviceId: c.service_id,
      weekdayMask: computeWeekdayMask(c),
      startDate: normalizeDate(c.start_date) ?? validFrom,
      endDate: normalizeDate(c.end_date) ?? validUntil,
      addedDates: ex?.added ?? new Set<string>(),
      removedDates: ex?.removed ?? new Set<string>(),
    });
  }

  for (const [serviceId, ex] of exceptionsByService) {
    if (calendarsById.has(serviceId)) continue;
    calendarsById.set(serviceId, {
      serviceId,
      weekdayMask: 0,
      startDate: validFrom,
      endDate: validUntil,
      addedDates: ex.added,
      removedDates: ex.removed,
    });
  }

  const stopTimesByTrip = new Map<
    string,
    {
      stopId: string;
      stopSequence: number;
      arrivalMinutes: number;
      departureMinutes: number;
      pickupType: string;
      dropOffType: string;
    }[]
  >();

  for (const st of parseCsvRows(files.stopTimesCsv)) {
    if (!st.trip_id || !st.stop_id) continue;
    const seq = Number.parseInt(st.stop_sequence ?? "", 10);
    const depMin = parseTimeToMinutes(st.departure_time || st.arrival_time);
    const arrMin = parseTimeToMinutes(st.arrival_time || st.departure_time);
    if (Number.isNaN(seq) || depMin === null || arrMin === null) continue;

    let list = stopTimesByTrip.get(st.trip_id);
    if (!list) {
      list = [];
      stopTimesByTrip.set(st.trip_id, list);
    }
    list.push({
      stopId: st.stop_id,
      stopSequence: seq,
      arrivalMinutes: arrMin,
      departureMinutes: depMin,
      pickupType: (st.pickup_type ?? "0").trim(),
      dropOffType: (st.drop_off_type ?? "0").trim(),
    });
  }

  for (const list of stopTimesByTrip.values()) {
    list.sort((a, b) => a.stopSequence - b.stopSequence);
  }

  return {
    feedId: files.feedId,
    validFrom,
    validUntil,
    routesById,
    stopsById,
    trips,
    calendarsById,
    stopTimesByTrip,
  };
}

function isServiceActiveOnDay(
  cal:
    | {
        weekdayMask: number;
        startDate: string;
        endDate: string;
        addedDates: Set<string>;
        removedDates: Set<string>;
      }
    | undefined,
  day: RepresentativeDaySpec,
): boolean {
  if (!cal) return false;
  if (cal.removedDates.has(day.ymd)) return false;
  if (cal.addedDates.has(day.ymd)) return true;
  if (day.ymd < cal.startDate || day.ymd > cal.endDate) return false;
  return ((cal.weekdayMask >> day.bitIndex) & 1) === 1;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

interface DirTripSets {
  readonly totalTrips: Set<string>;
  readonly morningTrips: Set<string>;
  readonly daytimeTrips: Set<string>;
}

interface StopAccum {
  name: string;
  routeNames: Set<string>;
  hasStationDirect: boolean;
  dayRouteDirCounts: Record<DayKey, Map<string, Map<string, DirTripSets>>>;
  dayLastDeparture: Record<DayKey, number | null>;
  dayLastReturnArrival: Record<
    DayKey,
    { arrivalMin: number; stationDepMin: number } | null
  >;
}

function createEmptyDayRecord<T>(init: () => T): Record<DayKey, T> {
  return {
    mon: init(),
    tue: init(),
    wed: init(),
    thu: init(),
    fri: init(),
    sat: init(),
    sun: init(),
  };
}

function getOrCreateStopAccum(
  map: Map<string, StopAccum>,
  stopName: string,
): StopAccum {
  let acc = map.get(stopName);
  if (!acc) {
    acc = {
      name: stopName,
      routeNames: new Set<string>(),
      hasStationDirect: false,
      dayRouteDirCounts: createEmptyDayRecord(() => new Map()),
      dayLastDeparture: createEmptyDayRecord(() => null),
      dayLastReturnArrival: createEmptyDayRecord(() => null),
    };
    map.set(stopName, acc);
  }
  return acc;
}

function resolveDirectionGroupKey(params: {
  directionId: string;
  routeName: string;
  headsign: string;
  firstStopName: string;
  lastStopName: string;
}): string {
  const { directionId, routeName, headsign, firstStopName, lastStopName } =
    params;
  if (firstStopName === lastStopName || routeName.includes("循環")) {
    return "circular";
  }
  if (directionId) return `dir:${directionId}`;
  if (STATION_STOP_SET.has(firstStopName)) return "from-station";
  if (STATION_STOP_SET.has(lastStopName)) return "to-station";
  if (headsign.includes("松本駅") || headsign.includes("松本バスターミナル")) {
    return "to-station";
  }
  return `hs:${headsign || lastStopName}`;
}

function sumOneWayTripsForDay(
  routeMap: Map<string, Map<string, DirTripSets>>,
): { total: number; morning: number; daytime: number } {
  let total = 0;
  let morning = 0;
  let daytime = 0;
  for (const dirMap of routeMap.values()) {
    let maxTotal = 0;
    let maxMorning = 0;
    let maxDaytime = 0;
    for (const sets of dirMap.values()) {
      if (sets.totalTrips.size > maxTotal) maxTotal = sets.totalTrips.size;
      if (sets.morningTrips.size > maxMorning)
        maxMorning = sets.morningTrips.size;
      if (sets.daytimeTrips.size > maxDaytime)
        maxDaytime = sets.daytimeTrips.size;
    }
    total += maxTotal;
    morning += maxMorning;
    daytime += maxDaytime;
  }
  return { total, morning, daytime };
}

/**
 * GTFS-JP と 35地区マッピングから車なし診断用データセットを構築する。
 */
export function buildCarFreeDataset(params: {
  feeds: readonly ParsedCarFreeGtfsFeed[];
  areaCompare: AreaCompareDataset;
  generatedAt: string;
}): CarFreeDataset {
  const { feeds, areaCompare, generatedAt } = params;
  if (feeds.length === 0) {
    throw new Error("At least 1 GTFS feed is required");
  }

  const validFromDates = feeds.map((f) => f.validFrom).sort();
  const validUntilDates = feeds.map((f) => f.validUntil).sort();
  const gtfsValidFrom =
    validFromDates[validFromDates.length - 1] ?? "2026-08-01";
  const gtfsValidUntil = validUntilDates[0] ?? "2028-03-31";
  const week = selectRepresentativeWeek(gtfsValidFrom, gtfsValidUntil);

  const stopAccums = new Map<string, StopAccum>();
  const allRouteNames = new Set<string>();

  for (const feed of feeds) {
    for (const trip of feed.trips) {
      const route = feed.routesById.get(trip.routeId);
      const cal = feed.calendarsById.get(trip.serviceId);
      const stopTimes = feed.stopTimesByTrip.get(trip.tripId);
      if (!route || !cal || !stopTimes || stopTimes.length < 2) continue;

      const activeDays = week.days.filter((d) => isServiceActiveOnDay(cal, d));
      if (activeDays.length === 0) continue;

      const firstStopName =
        feed.stopsById.get(stopTimes[0]?.stopId ?? "")?.stopName ?? "";
      const lastStopName =
        feed.stopsById.get(stopTimes[stopTimes.length - 1]?.stopId ?? "")
          ?.stopName ?? "";

      const routeKey = `${feed.feedId}:${route.routeId}`;
      const dirKey = resolveDirectionGroupKey({
        directionId: trip.directionId,
        routeName: route.name,
        headsign: trip.headsign,
        firstStopName,
        lastStopName,
      });

      const tripServesStation = stopTimes.some((st) => {
        const name = feed.stopsById.get(st.stopId)?.stopName;
        return name ? STATION_STOP_SET.has(name) : false;
      });

      allRouteNames.add(route.name);

      let activeStationDepMin: number | null = null;

      for (let i = 0; i < stopTimes.length; i++) {
        const st = stopTimes[i];
        if (!st) continue;
        const stopInfo = feed.stopsById.get(st.stopId);
        if (!stopInfo) continue;

        const acc = getOrCreateStopAccum(stopAccums, stopInfo.stopName);
        acc.routeNames.add(route.name);
        if (tripServesStation) {
          acc.hasStationDirect = true;
        }

        const isLastStop = i === stopTimes.length - 1;
        const isBoardable = st.pickupType !== "1" && !isLastStop;
        const isAlightable = st.dropOffType !== "1";

        if (activeStationDepMin !== null && isAlightable) {
          if (st.arrivalMinutes >= activeStationDepMin) {
            for (const day of activeDays) {
              const prev = acc.dayLastReturnArrival[day.key];
              if (!prev || activeStationDepMin > prev.stationDepMin) {
                acc.dayLastReturnArrival[day.key] = {
                  arrivalMin: st.arrivalMinutes,
                  stationDepMin: activeStationDepMin,
                };
              }
            }
          }
        }

        if (isBoardable) {
          for (const day of activeDays) {
            const routeMap = acc.dayRouteDirCounts[day.key];
            let dirMap = routeMap.get(routeKey);
            if (!dirMap) {
              dirMap = new Map();
              routeMap.set(routeKey, dirMap);
            }
            let sets = dirMap.get(dirKey);
            if (!sets) {
              sets = {
                totalTrips: new Set<string>(),
                morningTrips: new Set<string>(),
                daytimeTrips: new Set<string>(),
              };
              dirMap.set(dirKey, sets);
            }
            sets.totalTrips.add(trip.tripId);
            if (st.departureMinutes >= 360 && st.departureMinutes < 540) {
              sets.morningTrips.add(trip.tripId);
            }
            if (st.departureMinutes >= 540 && st.departureMinutes < 1020) {
              sets.daytimeTrips.add(trip.tripId);
            }

            const prevLastDep = acc.dayLastDeparture[day.key];
            if (prevLastDep === null || st.departureMinutes > prevLastDep) {
              acc.dayLastDeparture[day.key] = st.departureMinutes;
            }
          }
        }

        if (STATION_STOP_SET.has(stopInfo.stopName) && isBoardable) {
          activeStationDepMin = st.departureMinutes;
        }
      }
    }
  }

  let noSundayStopCount = 0;
  let noWeekendStopCount = 0;
  let weekdayLimitedStopCount = 0;

  const districts: CarFreeDistrictRecord[] = areaCompare.districts.map((d) => {
    const stops: CarFreeStopStats[] = [];

    for (const bs of d.transit.busStops) {
      const acc = stopAccums.get(bs.name);
      if (!acc || acc.routeNames.size === 0) continue;

      const weekdayKeys: DayKey[] = ["mon", "tue", "wed", "thu", "fri"];
      const wdSums = weekdayKeys.map((k) =>
        sumOneWayTripsForDay(acc.dayRouteDirCounts[k]),
      );
      const wdTotals = wdSums.map((s) => s.total);
      const activeWeekdays = wdTotals.filter((t) => t > 0).length;
      const runsEveryWeekday = activeWeekdays === 5;
      const isWeekdayLimited = activeWeekdays > 0 && activeWeekdays < 5;

      const avgTotal = wdSums.reduce((sum, s) => sum + s.total, 0) / 5;
      const avgMorning = wdSums.reduce((sum, s) => sum + s.morning, 0) / 5;
      const avgDaytime = wdSums.reduce((sum, s) => sum + s.daytime, 0) / 5;

      const satSum = sumOneWayTripsForDay(acc.dayRouteDirCounts.sat);
      const sunSum = sumOneWayTripsForDay(acc.dayRouteDirCounts.sun);

      let weekdayLastReturn: {
        arrivalMin: number;
        stationDepMin: number;
      } | null = null;
      let weekdayLastDepartureMin: number | null = null;

      for (const k of weekdayKeys) {
        const ret = acc.dayLastReturnArrival[k];
        if (
          ret &&
          (!weekdayLastReturn ||
            ret.stationDepMin > weekdayLastReturn.stationDepMin)
        ) {
          weekdayLastReturn = ret;
        }
        const dep = acc.dayLastDeparture[k];
        if (
          dep !== null &&
          (weekdayLastDepartureMin === null || dep > weekdayLastDepartureMin)
        ) {
          weekdayLastDepartureMin = dep;
        }
      }

      if (sunSum.total === 0) noSundayStopCount++;
      if (satSum.total === 0 && sunSum.total === 0) noWeekendStopCount++;
      if (isWeekdayLimited) weekdayLimitedStopCount++;

      stops.push({
        name: acc.name,
        routeCount: acc.routeNames.size,
        routeNames: [...acc.routeNames].sort((a, b) =>
          a.localeCompare(b, "ja"),
        ),
        hasStationDirect: acc.hasStationDirect,
        runsEveryWeekday,
        isWeekdayLimited,
        weekdayOneWayTrips: roundOneDecimal(avgTotal),
        weekdayMorningOneWayTrips: roundOneDecimal(avgMorning),
        weekdayDaytimeOneWayTrips: roundOneDecimal(avgDaytime),
        saturdayOneWayTrips: roundOneDecimal(satSum.total),
        sundayOneWayTrips: roundOneDecimal(sunSum.total),
        weekdayLastReturnArrivalMin: weekdayLastReturn?.arrivalMin ?? null,
        weekdayLastReturnStationDepMin:
          weekdayLastReturn?.stationDepMin ?? null,
        weekdayLastDepartureMin,
        saturdayLastReturnStationDepMin:
          acc.dayLastReturnArrival.sat?.stationDepMin ?? null,
        saturdayLastReturnArrivalMin:
          acc.dayLastReturnArrival.sat?.arrivalMin ?? null,
        saturdayLastDepartureMin: acc.dayLastDeparture.sat,
        sundayLastReturnStationDepMin:
          acc.dayLastReturnArrival.sun?.stationDepMin ?? null,
        sundayLastReturnArrivalMin:
          acc.dayLastReturnArrival.sun?.arrivalMin ?? null,
        sundayLastDepartureMin: acc.dayLastDeparture.sun,
      });
    }

    stops.sort(
      (a, b) =>
        b.weekdayOneWayTrips - a.weekdayOneWayTrips ||
        b.sundayOneWayTrips - a.sundayOneWayTrips ||
        a.name.localeCompare(b.name, "ja"),
    );

    const everyWeekdayStopCount = stops.filter(
      (s) => s.runsEveryWeekday,
    ).length;
    const districtLimitedCount = stops.filter((s) => s.isWeekdayLimited).length;
    const saturdayStopCount = stops.filter(
      (s) => s.saturdayOneWayTrips > 0,
    ).length;
    const sundayStopCount = stops.filter((s) => s.sundayOneWayTrips > 0).length;

    return {
      id: d.id,
      code: d.code,
      name: d.name,
      displayName: d.displayName,
      blockName: d.blockName,
      areaType: d.areaType,
      areaTypeLabel: d.areaTypeLabel,
      landmark: getDistrictLandmark(d.id),
      stations: d.transit.stations.map((st) => ({
        name: st.name,
        lines: st.lines,
        operators: st.operators,
      })),
      stopCount: stops.length,
      routeCount: d.transit.busRouteCount,
      everyWeekdayStopCount,
      weekdayLimitedStopCount: districtLimitedCount,
      saturdayStopCount,
      sundayStopCount,
      stops,
      officialLinks: {
        chikuInfoUrl: d.officialLinks.chikuInfoUrl,
        hazardMapPageUrl: d.officialLinks.hazardMapPageUrl,
      },
    };
  });

  const mappedStopCount = districts.reduce((sum, d) => sum + d.stopCount, 0);

  return carFreeDatasetSchema.parse({
    version: "1.0",
    generatedAt,
    site: "https://modata.raichonomichi.net",
    representativeWeek: {
      startDate: week.startDate,
      endDate: week.endDate,
    },
    periods: {
      gtfsValidFrom,
      gtfsValidUntil,
      railwayYear: areaCompare.periods.railwayYear,
    },
    stats: {
      districtCount: 35,
      mappedStopCount,
      routeCount: allRouteNames.size,
      railStationCount: areaCompare.cityTotals.stationCount,
      noSundayStopCount,
      noWeekendStopCount,
      weekdayLimitedStopCount,
    },
    coverageNotes: [
      `ぐるっとまつもとバス GTFS-JP 全${allRouteNames.size}路線の全便時刻表（代表通常週 ${week.startDate}〜${week.endDate}）をもとに、片道相当の運行本数と最終便時刻を停留所・地区単位で算出しています。`,
      "往復で同一停留所に複数方向が発着する路線は、路線×方面ごとの最大便数で片道相当本数へ補正しています。",
      "松本駅周辺（お城口・アルプス口・バスターミナル・バスターミナル北）から各停留所に向かう最終便の出発時刻で判定します。地区内移動は各停留所の最終発車時刻を使います。平日は月〜金のうち最も遅い時刻です。曜日・行き先ごとの運行をご確認ください。",
      "JR・アルピコ交通上高地線の時刻表・運行本数、高速バス、松本空港シャトル、デマンド交通「のるーと松本」等は GTFS-JP 未収録です。鉄道併用時は各公式時刻表をご確認ください。",
    ],
    districts,
  });
}
