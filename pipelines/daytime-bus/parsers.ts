import {
  DAYTIME_FLAG_CAN_ALIGHT,
  DAYTIME_FLAG_CAN_BOARD,
  type DaytimeBusDataset,
  type DaytimeBusRoute,
  type DaytimeBusStop,
  type DaytimeBusTrip,
  type DaytimeFacility,
  type DaytimeStopTimeTuple,
  daytimeBusDatasetSchema,
  type UncoveredRoute,
} from "../../src/lib/daytime-bus-schema";
import type { GtfsFeedId, LastBusService } from "../../src/lib/last-bus-schema";
import { parseCsvRows } from "../csv";
import {
  FEED_FULL_NAMES,
  FEED_LABELS,
  MATSUMOTO_STATION_STOP_NAMES,
} from "../last-bus/curation";
import { parseTimeToMinutes } from "../last-bus/parsers";
import {
  CURATED_FACILITY_SPECS,
  NON_GTFS_TRANSIT_ITEMS,
  OFFICIAL_DAYTIME_LINKS,
  PILOT_ROUTE_SPECS,
  POPULAR_ORIGIN_STOP_NAMES,
} from "./curation";

export interface RawDaytimeGtfsFeedFiles {
  feedId: GtfsFeedId;
  feedInfoCsv: string;
  routesCsv: string;
  stopsCsv: string;
  tripsCsv: string;
  calendarCsv: string;
  calendarDatesCsv?: string;
  stopTimesCsv: string;
}

export interface ParsedDaytimeGtfsStop {
  stopId: string;
  stopName: string;
  platformCode: string;
}

export interface ParsedDaytimeGtfsRoute {
  routeId: string;
  name: string;
  color: string;
  textColor: string;
}

export interface ParsedDaytimeGtfsTrip {
  tripId: string;
  routeId: string;
  serviceId: string;
  headsign: string;
}

export interface ParsedDaytimeGtfsStopTime {
  tripId: string;
  stopId: string;
  stopSequence: number;
  arrivalMinutes: number;
  departureMinutes: number;
  stopHeadsign: string;
  pickupType: string;
  dropOffType: string;
}

export interface ParsedDaytimeGtfsCalendar {
  serviceId: string;
  daysLabel: string;
  weekdayMask: number;
  startDate: string;
  endDate: string;
  addedDates: string[];
  removedDates: string[];
}

export interface ParsedDaytimeGtfsFeed {
  feedId: GtfsFeedId;
  feedName: string;
  version: string;
  validFrom: string;
  validUntil: string;
  calendarDatesUntil: string | null;
  routes: ParsedDaytimeGtfsRoute[];
  stopsById: Map<string, ParsedDaytimeGtfsStop>;
  trips: ParsedDaytimeGtfsTrip[];
  calendarsById: Map<string, ParsedDaytimeGtfsCalendar>;
  stopTimes: ParsedDaytimeGtfsStopTime[];
}

export interface MhlwMatchedFacility {
  id: string;
  officialName: string;
  shortName: string;
  prefectureCode: string;
  cityCode: string;
  address: string;
  sourceFile: string;
}

const STATION_STOP_SET = new Set<string>(MATSUMOTO_STATION_STOP_NAMES);

function normalizeDate(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  return null;
}

function normalizeHexColor(
  value: string | undefined,
  fallback: string,
): string {
  const clean = (value ?? "").trim().replace(/^#/, "");
  return /^[0-9A-Fa-f]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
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

function formatDaysLabel(mask: number, hasAddedDates: boolean): string {
  if (mask === 127) return "毎日";
  if (mask === 31) return "平日（月〜金）";
  if (mask === 96) return hasAddedDates ? "土休日" : "土日";
  if (mask === 63) return "月〜土";
  if (mask === 0) return "特定日";
  const labels = ["月", "火", "水", "木", "金", "土", "日"];
  const active: string[] = [];
  for (let i = 0; i < labels.length; i++) {
    if ((mask & (1 << i)) !== 0) {
      active.push(labels[i]);
    }
  }
  return active.join("・");
}

function compareRouteId(a: string, b: string): number {
  const na = Number.parseInt(a, 10);
  const nb = Number.parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) {
    return na - nb;
  }
  return a.localeCompare(b, "ja");
}

/**
 * 生 GTFS-JP CSV 群を日中往復検索向けにパースする（着発時刻と乗降区分の双方を保持）。
 */
export function parseRawDaytimeGtfsFeed(
  files: RawDaytimeGtfsFeedFiles,
): ParsedDaytimeGtfsFeed {
  const feedInfo = parseCsvRows(files.feedInfoCsv)[0] ?? {};
  const routeRows = parseCsvRows(files.routesCsv);
  const stopRows = parseCsvRows(files.stopsCsv);
  const tripRows = parseCsvRows(files.tripsCsv);
  const calendarRows = parseCsvRows(files.calendarCsv);
  const calendarDateRows = files.calendarDatesCsv
    ? parseCsvRows(files.calendarDatesCsv)
    : [];
  const stopTimeRows = parseCsvRows(files.stopTimesCsv);

  const routes: ParsedDaytimeGtfsRoute[] = routeRows
    .filter((r) => Boolean(r.route_id))
    .map((r) => ({
      routeId: r.route_id,
      name: r.route_long_name || r.route_short_name || r.route_id,
      color: normalizeHexColor(r.route_color, "244666"),
      textColor: normalizeHexColor(r.route_text_color, "FFFFFF"),
    }));

  const stopsById = new Map<string, ParsedDaytimeGtfsStop>();
  for (const s of stopRows) {
    if (!s.stop_id || !s.stop_name) continue;
    stopsById.set(s.stop_id, {
      stopId: s.stop_id,
      stopName: s.stop_name,
      platformCode: (s.platform_code ?? "").trim(),
    });
  }

  const trips: ParsedDaytimeGtfsTrip[] = tripRows
    .filter((t) => t.trip_id && t.route_id && t.service_id)
    .map((t) => ({
      tripId: t.trip_id,
      routeId: t.route_id,
      serviceId: t.service_id,
      headsign: (t.trip_headsign ?? "").trim() || "方面指定なし",
    }));

  const exceptionsByService = new Map<
    string,
    { added: Set<string>; removed: Set<string> }
  >();
  let calendarDatesUntil: string | null = null;

  for (const cd of calendarDateRows) {
    const serviceId = cd.service_id;
    const date = normalizeDate(cd.date);
    if (!serviceId || !date) continue;
    if (!calendarDatesUntil || date > calendarDatesUntil) {
      calendarDatesUntil = date;
    }
    let bucket = exceptionsByService.get(serviceId);
    if (!bucket) {
      bucket = { added: new Set<string>(), removed: new Set<string>() };
      exceptionsByService.set(serviceId, bucket);
    }
    if (cd.exception_type === "1") {
      bucket.added.add(date);
    } else if (cd.exception_type === "2") {
      bucket.removed.add(date);
    }
  }

  const validFrom = normalizeDate(feedInfo.feed_start_date) ?? "2026-08-01";
  const validUntil = normalizeDate(feedInfo.feed_end_date) ?? "2028-03-31";

  const calendarsById = new Map<string, ParsedDaytimeGtfsCalendar>();
  for (const c of calendarRows) {
    if (!c.service_id) continue;
    const mask = computeWeekdayMask(c);
    const ex = exceptionsByService.get(c.service_id);
    const addedDates = ex ? [...ex.added].sort() : [];
    const removedDates = ex ? [...ex.removed].sort() : [];
    calendarsById.set(c.service_id, {
      serviceId: c.service_id,
      daysLabel: formatDaysLabel(mask, addedDates.length > 0),
      weekdayMask: mask,
      startDate: normalizeDate(c.start_date) ?? validFrom,
      endDate: normalizeDate(c.end_date) ?? validUntil,
      addedDates,
      removedDates,
    });
  }

  const stopTimes: ParsedDaytimeGtfsStopTime[] = [];
  for (const st of stopTimeRows) {
    const arrival = parseTimeToMinutes(st.arrival_time || st.departure_time);
    const departure = parseTimeToMinutes(st.departure_time || st.arrival_time);
    const seq = Number.parseInt(st.stop_sequence ?? "", 10);
    if (
      !st.trip_id ||
      !st.stop_id ||
      arrival === null ||
      departure === null ||
      Number.isNaN(seq)
    ) {
      continue;
    }
    stopTimes.push({
      tripId: st.trip_id,
      stopId: st.stop_id,
      stopSequence: seq,
      arrivalMinutes: arrival,
      departureMinutes: departure,
      stopHeadsign: (st.stop_headsign ?? "").trim(),
      pickupType: (st.pickup_type ?? "0").trim(),
      dropOffType: (st.drop_off_type ?? "0").trim(),
    });
  }

  return {
    feedId: files.feedId,
    feedName: FEED_FULL_NAMES[files.feedId],
    version: feedInfo.feed_version || "unknown",
    validFrom,
    validUntil,
    calendarDatesUntil,
    routes,
    stopsById,
    trips,
    calendarsById,
    stopTimes,
  };
}

/**
 * 厚生労働省 医療情報ネット CSV から対象医療機関IDの実在・名称・所在地のみを抽出する
 * （診療曜日・休診日等の時刻情報は転載防止のため取得しない）。
 */
export function parseMhlwFacilityCsv(params: {
  csvText: string;
  targetIds: ReadonlySet<string>;
  sourceFile: string;
}): Map<string, MhlwMatchedFacility> {
  const { csvText, targetIds, sourceFile } = params;
  const rows = parseCsvRows(csvText);
  const matched = new Map<string, MhlwMatchedFacility>();

  for (const row of rows) {
    const id = (row.ID ?? "").trim();
    if (!id || !targetIds.has(id)) continue;

    const officialName = (row.正式名称 ?? "").trim();
    const shortName = (row.略称 ?? "").trim();
    const prefectureCode = (row.都道府県コード ?? "").trim();
    const cityCode = (row.市区町村コード ?? "").trim();
    const address = (row.所在地 ?? "").trim();

    if (!officialName || !address) {
      throw new Error(
        `MHLW record ${id} in ${sourceFile} is missing officialName or address`,
      );
    }

    matched.set(id, {
      id,
      officialName,
      shortName,
      prefectureCode,
      cityCode,
      address,
      sourceFile,
    });
  }

  return matched;
}

/**
 * GTFS-JP 2フィードと厚労省医療情報ネット照合結果を統合し、検証済みデータセットを構築する。
 */
export function buildDaytimeBusDataset(params: {
  feeds: ParsedDaytimeGtfsFeed[];
  mhlwFacilities: ReadonlyMap<string, MhlwMatchedFacility>;
  mhlwSnapshotDate: string;
  generatedAt: string;
}): DaytimeBusDataset {
  const { feeds, mhlwFacilities, mhlwSnapshotDate, generatedAt } = params;

  const pilotSpecByKey = new Map(PILOT_ROUTE_SPECS.map((s) => [s.key, s]));
  const rawRouteMap = new Map<
    string,
    {
      feedId: GtfsFeedId;
      route: ParsedDaytimeGtfsRoute;
      isPilot: boolean;
      timetablePdfUrl?: string;
      circularTripCount: number;
      totalTripCount: number;
      stopNames: Set<string>;
      stopPaths: string[][];
    }
  >();
  const rawServiceMap = new Map<
    string,
    { feedId: GtfsFeedId; calendar: ParsedDaytimeGtfsCalendar }
  >();

  const pilotStopRouteKeys = new Map<string, Set<string>>();
  const uncoveredStopRouteNames = new Map<string, Set<string>>();

  interface IntermediateTrip {
    id: string;
    routeKey: string;
    serviceKey: string;
    headsign: string;
    stops: Array<{
      stopName: string;
      arrivalMinutes: number;
      departureMinutes: number;
      headsign: string;
      platformCode: string;
      flags: number;
    }>;
  }

  const intermediateTrips: IntermediateTrip[] = [];

  for (const feed of feeds) {
    const tripById = new Map(feed.trips.map((t) => [t.tripId, t]));
    const stopTimesByTrip = new Map<string, ParsedDaytimeGtfsStopTime[]>();
    for (const st of feed.stopTimes) {
      let arr = stopTimesByTrip.get(st.tripId);
      if (!arr) {
        arr = [];
        stopTimesByTrip.set(st.tripId, arr);
      }
      arr.push(st);
    }

    const routeNameById = new Map<string, string>();
    for (const r of feed.routes) {
      const routeKey = `${feed.feedId}:${r.routeId}`;
      const spec = pilotSpecByKey.get(routeKey);
      if (spec && r.name !== spec.expectedName) {
        throw new Error(
          `Route ${routeKey} name mismatch: expected "${spec.expectedName}", got "${r.name}"`,
        );
      }
      routeNameById.set(r.routeId, r.name);
      rawRouteMap.set(routeKey, {
        feedId: feed.feedId,
        route: r,
        isPilot: Boolean(spec),
        timetablePdfUrl: spec?.timetablePdfUrl,
        circularTripCount: 0,
        totalTripCount: 0,
        stopNames: new Set(),
        stopPaths: [],
      });
    }

    for (const [serviceId, cal] of feed.calendarsById) {
      rawServiceMap.set(`${feed.feedId}:${serviceId}`, {
        feedId: feed.feedId,
        calendar: cal,
      });
    }

    for (const [tripId, sts] of stopTimesByTrip) {
      sts.sort((a, b) => a.stopSequence - b.stopSequence);
      const trip = tripById.get(tripId);
      if (!trip) continue;

      const routeKey = `${feed.feedId}:${trip.routeId}`;
      const routeInfo = rawRouteMap.get(routeKey);
      if (!routeInfo) continue;

      if (!routeInfo.isPilot) {
        const routeName = routeNameById.get(trip.routeId) ?? trip.routeId;
        for (const st of sts) {
          const stop = feed.stopsById.get(st.stopId);
          if (!stop) continue;
          let set = uncoveredStopRouteNames.get(stop.stopName);
          if (!set) {
            set = new Set<string>();
            uncoveredStopRouteNames.set(stop.stopName, set);
          }
          set.add(routeName);
        }
        continue;
      }

      if (sts.length < 2) continue;

      const resolvedStops: IntermediateTrip["stops"] = [];
      for (let i = 0; i < sts.length; i++) {
        const st = sts[i];
        const stop = feed.stopsById.get(st.stopId);
        if (!stop) continue;

        const canBoard = st.pickupType !== "1" && i < sts.length - 1;
        const canAlight = st.dropOffType !== "1" && i > 0;
        const flags =
          (canBoard ? DAYTIME_FLAG_CAN_BOARD : 0) |
          (canAlight ? DAYTIME_FLAG_CAN_ALIGHT : 0);

        routeInfo.stopNames.add(stop.stopName);
        let stopRouteSet = pilotStopRouteKeys.get(stop.stopName);
        if (!stopRouteSet) {
          stopRouteSet = new Set<string>();
          pilotStopRouteKeys.set(stop.stopName, stopRouteSet);
        }
        stopRouteSet.add(routeKey);

        resolvedStops.push({
          stopName: stop.stopName,
          arrivalMinutes: st.arrivalMinutes,
          departureMinutes: st.departureMinutes,
          headsign: st.stopHeadsign || trip.headsign,
          platformCode: stop.platformCode,
          flags,
        });
      }

      if (resolvedStops.length < 2) continue;

      const firstName = resolvedStops[0].stopName;
      const lastName = resolvedStops[resolvedStops.length - 1].stopName;
      routeInfo.totalTripCount++;
      if (
        firstName === lastName ||
        (STATION_STOP_SET.has(firstName) && STATION_STOP_SET.has(lastName))
      ) {
        routeInfo.circularTripCount++;
      }
      routeInfo.stopPaths.push(resolvedStops.map((s) => s.stopName));

      intermediateTrips.push({
        id: `${feed.feedId}:${tripId}`,
        routeKey,
        serviceKey: `${feed.feedId}:${trip.serviceId}`,
        headsign: trip.headsign,
        stops: resolvedStops,
      });
    }
  }

  for (const spec of PILOT_ROUTE_SPECS) {
    if (!rawRouteMap.has(spec.key)) {
      throw new Error(`Missing required pilot GTFS route: ${spec.key}`);
    }
  }

  // 1. Pilot routes (sorted deterministically)
  const sortedPilotRouteEntries = [...rawRouteMap.entries()]
    .filter(([, info]) => info.isPilot)
    .sort(([, ra], [, rb]) => {
      if (ra.feedId !== rb.feedId) {
        return ra.feedId.localeCompare(rb.feedId);
      }
      return compareRouteId(ra.route.routeId, rb.route.routeId);
    });

  const routeIdxByKey = new Map<string, number>();
  sortedPilotRouteEntries.forEach(([routeKey], idx) => {
    routeIdxByKey.set(routeKey, idx);
  });

  // 2. Pilot stops (sorted deterministically by Japanese name)
  const sortedPilotStopNames = [...pilotStopRouteKeys.keys()].sort((a, b) =>
    a.localeCompare(b, "ja"),
  );
  const stopIdxByName = new Map<string, number>();
  const stops: DaytimeBusStop[] = sortedPilotStopNames.map((name, idx) => {
    stopIdxByName.set(name, idx);
    const routeIndices = [...(pilotStopRouteKeys.get(name) ?? [])]
      .map((rk) => routeIdxByKey.get(rk))
      .filter((v): v is number => v !== undefined)
      .sort((a, b) => a - b);
    return {
      id: `ds-${String(idx + 1).padStart(3, "0")}`,
      name,
      routeIndices,
    };
  });

  const routes: DaytimeBusRoute[] = sortedPilotRouteEntries.map(
    ([routeKey, info]) => {
      const orderedPaths = [...info.stopPaths].sort(
        (a, b) => b.length - a.length,
      );
      const seenStopIndices = new Set<number>();
      const stopIndices: number[] = [];
      for (const p of orderedPaths) {
        for (const name of p) {
          const sIdx = stopIdxByName.get(name);
          if (sIdx !== undefined && !seenStopIndices.has(sIdx)) {
            seenStopIndices.add(sIdx);
            stopIndices.push(sIdx);
          }
        }
      }

      const isCircular =
        info.totalTripCount > 0 &&
        info.circularTripCount * 2 >= info.totalTripCount;

      return {
        key: routeKey,
        feedId: info.feedId,
        feedLabel: FEED_LABELS[info.feedId],
        routeId: info.route.routeId,
        name: info.route.name,
        color: info.route.color,
        textColor: info.route.textColor,
        isCircular,
        timetablePdfUrl: info.timetablePdfUrl as string,
        stopIndices,
      };
    },
  );

  // 3. Uncovered routes & uncovered stops
  const uncoveredRoutes: UncoveredRoute[] = [...rawRouteMap.entries()]
    .filter(([, info]) => !info.isPilot)
    .sort(([, ra], [, rb]) => {
      if (ra.feedId !== rb.feedId) {
        return ra.feedId.localeCompare(rb.feedId);
      }
      return compareRouteId(ra.route.routeId, rb.route.routeId);
    })
    .map(([routeKey, info]) => ({
      key: routeKey,
      feedId: info.feedId,
      feedLabel: FEED_LABELS[info.feedId],
      routeId: info.route.routeId,
      name: info.route.name,
      timetableInfoUrl: OFFICIAL_DAYTIME_LINKS.matsumotoRouteAndTimetable,
    }));

  const uncoveredStops: Record<string, string[]> = {};
  const sortedUncoveredStopNames = [...uncoveredStopRouteNames.keys()]
    .filter((name) => !stopIdxByName.has(name))
    .sort((a, b) => a.localeCompare(b, "ja"));
  for (const name of sortedUncoveredStopNames) {
    const routeNames = [...(uncoveredStopRouteNames.get(name) ?? [])].sort(
      (a, b) => a.localeCompare(b, "ja"),
    );
    if (routeNames.length > 0) {
      uncoveredStops[name] = routeNames;
    }
  }

  // 4. Services, headsigns, platformCodes, trips
  const usedServiceKeys = new Set<string>();
  for (const t of intermediateTrips) {
    usedServiceKeys.add(t.serviceKey);
  }
  for (const extraKey of [
    "guruttomatsumotobus1:平日",
    "guruttomatsumotobus1:土休日",
  ]) {
    if (rawServiceMap.has(extraKey)) {
      usedServiceKeys.add(extraKey);
    }
  }

  const sortedServiceKeys = [...usedServiceKeys].sort((a, b) =>
    a.localeCompare(b, "ja"),
  );
  const serviceIdxByKey = new Map<string, number>();
  const services: LastBusService[] = sortedServiceKeys.flatMap((key) => {
    const raw = rawServiceMap.get(key);
    if (!raw) return [];
    const idx = serviceIdxByKey.size;
    serviceIdxByKey.set(key, idx);
    return [
      {
        key,
        feedId: raw.feedId,
        serviceId: raw.calendar.serviceId,
        daysLabel: raw.calendar.daysLabel,
        weekdayMask: raw.calendar.weekdayMask,
        startDate: raw.calendar.startDate,
        endDate: raw.calendar.endDate,
        addedDates: raw.calendar.addedDates,
        removedDates: raw.calendar.removedDates,
      },
    ];
  });

  const headsignIdxByText = new Map<string, number>();
  const headsigns: string[] = [];
  const internHeadsign = (text: string): number => {
    let idx = headsignIdxByText.get(text);
    if (idx === undefined) {
      idx = headsigns.length;
      headsignIdxByText.set(text, idx);
      headsigns.push(text);
    }
    return idx;
  };

  const platformIdxByCode = new Map<string, number>();
  const platformCodes: string[] = [];
  const internPlatform = (code: string): number => {
    let idx = platformIdxByCode.get(code);
    if (idx === undefined) {
      idx = platformCodes.length;
      platformIdxByCode.set(code, idx);
      platformCodes.push(code);
    }
    return idx;
  };
  internPlatform("");

  const trips: DaytimeBusTrip[] = intermediateTrips
    .flatMap((t): DaytimeBusTrip[] => {
      const routeIndex = routeIdxByKey.get(t.routeKey);
      const serviceIndex = serviceIdxByKey.get(t.serviceKey);
      if (routeIndex === undefined || serviceIndex === undefined) return [];
      const headsignIndex = internHeadsign(t.headsign);
      const tuples: DaytimeStopTimeTuple[] = [];
      for (const st of t.stops) {
        const stopIndex = stopIdxByName.get(st.stopName);
        if (stopIndex === undefined) continue;
        tuples.push([
          stopIndex,
          st.arrivalMinutes,
          st.departureMinutes,
          internHeadsign(st.headsign),
          internPlatform(st.platformCode),
          st.flags,
        ]);
      }
      if (tuples.length < 2) return [];
      return [
        {
          id: t.id,
          routeIndex,
          serviceIndex,
          headsignIndex,
          stops: tuples,
        },
      ];
    })
    .sort((a, b) => {
      if (a.routeIndex !== b.routeIndex) return a.routeIndex - b.routeIndex;
      const aDep = a.stops[0]?.[2] ?? 0;
      const bDep = b.stops[0]?.[2] ?? 0;
      if (aDep !== bDep) return aDep - bDep;
      return a.id.localeCompare(b.id, "ja");
    });

  // 5. Resolve curated facilities with MHLW verification
  let verifiedCount = 0;
  let medicalFacilityCount = 0;
  let shoppingFacilityCount = 0;

  const facilities: DaytimeFacility[] = CURATED_FACILITY_SPECS.map((spec) => {
    const nearestStopIndices = spec.nearestStopNames.map((name) => {
      const idx = stopIdxByName.get(name);
      if (idx === undefined) {
        throw new Error(
          `Curated facility ${spec.id} nearest stop "${name}" not found in pilot GTFS stops`,
        );
      }
      return idx;
    });

    let mhlwVerification: DaytimeFacility["mhlwVerification"] = null;
    let officialName = spec.name;
    let address = spec.fallbackAddress;

    if (spec.category === "medical") {
      medicalFacilityCount++;
      if (!spec.mhlwId) {
        throw new Error(`Medical facility ${spec.id} is missing mhlwId`);
      }
      const mhlw = mhlwFacilities.get(spec.mhlwId);
      if (!mhlw) {
        throw new Error(
          `MHLW verification record not found for ${spec.id} (ID: ${spec.mhlwId})`,
        );
      }
      if (
        !mhlw.address.includes("松本市") &&
        !(mhlw.prefectureCode === "20" && mhlw.cityCode === "202")
      ) {
        throw new Error(
          `MHLW facility ${spec.mhlwId} is not in Matsumoto City: ${mhlw.address}`,
        );
      }
      verifiedCount++;
      officialName = mhlw.officialName;
      address = mhlw.address;
      mhlwVerification = {
        facilityId: mhlw.id,
        sourceFile: mhlw.sourceFile,
        verifiedAt: mhlwSnapshotDate,
        matchedOfficialName: mhlw.officialName,
        matchedAddress: mhlw.address,
      };
    } else {
      shoppingFacilityCount++;
    }

    return {
      id: spec.id,
      name: spec.name,
      officialName,
      category: spec.category,
      categoryLabel:
        spec.category === "medical" ? "病院・診療所" : "買い物・スーパー",
      areaLabel: spec.areaLabel,
      address,
      officialUrl: spec.officialUrl,
      officialUrlLabel: spec.officialUrlLabel,
      mhlwVerification,
      hoursNotice: spec.hoursNotice,
      nearestStopIndices,
      nearestStopNames: [...spec.nearestStopNames],
      walkingAccessBasis: spec.walkingAccessBasis,
    };
  });

  // 6. Popular origin stops
  const popularOriginStopIndices = POPULAR_ORIGIN_STOP_NAMES.map((name) => {
    const idx = stopIdxByName.get(name);
    if (idx === undefined) {
      throw new Error(
        `Popular origin stop "${name}" not found in pilot GTFS stops`,
      );
    }
    return idx;
  });

  // 7. GTFS feed metadata
  const feedMetaList = [...feeds]
    .sort((a, b) => a.feedId.localeCompare(b.feedId))
    .map((f) => ({
      feedId: f.feedId,
      feedName: f.feedName,
      version: f.version,
      validFrom: f.validFrom,
      validUntil: f.validUntil,
      calendarDatesUntil: f.calendarDatesUntil,
      routeCount: f.routes.length,
      stopCount: f.stopsById.size,
      tripCount: f.trips.length,
      stopTimeCount: f.stopTimes.length,
    }));

  return daytimeBusDatasetSchema.parse({
    version: "1.0",
    generatedAt,
    site: "https://modata.raichonomichi.net",
    notice:
      "本ページは松本市公式 GTFS-JP（静的時刻表）および厚生労働省 医療情報ネット オープンデータに基づく初版パイロット版（12路線・9施設）です。臨時運休・道路渋滞による遅延・年末年始等の特別運行は反映されない場合があるため、最新の時刻表 PDF・運行情報と各施設の公式案内をあわせてご確認ください。",
    outOfScopeNotice:
      "乗換えを伴う経路案内、自転車利用、市内の全バス路線網羅、バス位置・遅延のリアルタイム表示は初版の対象外です。",
    officialLinks: { ...OFFICIAL_DAYTIME_LINKS },
    sources: {
      gtfs: {
        name: "松本市 バス情報データ（GTFS-JP）",
        sourceUrl:
          "https://www.city.matsumoto.nagano.jp/soshiki/222/88191.html",
        license: "CC BY 4.0",
        attribution:
          "松本市「バス情報データ（GTFS-JPデータ）」（GTFSデータリポジトリ公開 / CC BY 4.0）",
        feeds: feedMetaList,
      },
      mhlw: {
        name: "厚生労働省 医療情報ネット（ナビイ）オープンデータ",
        sourceUrl:
          "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html",
        license: "公共データ利用規約（第1.0版）",
        attribution:
          "厚生労働省「医療情報ネットのオープンデータ」（公共データ利用規約（第1.0版） / 2026年6月1日時点）",
        snapshotDate: mhlwSnapshotDate,
        verifiedCount,
      },
    },
    stats: {
      pilotRouteCount: routes.length,
      uncoveredRouteCount: uncoveredRoutes.length,
      pilotStopCount: stops.length,
      uncoveredStopCount: Object.keys(uncoveredStops).length,
      tripCount: trips.length,
      facilityCount: facilities.length,
      medicalFacilityCount,
      shoppingFacilityCount,
    },
    popularOriginStopIndices,
    stops,
    routes,
    services,
    headsigns,
    platformCodes,
    trips,
    facilities,
    uncoveredRoutes,
    uncoveredStops,
    nonGtfsTransit: [...NON_GTFS_TRANSIT_ITEMS],
  });
}
