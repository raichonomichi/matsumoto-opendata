import {
  DAYTIME_FLAG_CAN_ALIGHT,
  DAYTIME_FLAG_CAN_BOARD,
  type DaytimeBusDataset,
  type DaytimeBusTrip,
  type DaytimeFacility,
} from "./daytime-bus-schema";
import {
  describeDayPattern,
  formatMinutesToHHMM,
  formatYmdWithWeekday,
  getJstDateTimeParts,
  isServiceActiveOnDate,
  shiftYmd,
} from "./last-bus-engine";
import type { GtfsFeedId } from "./last-bus-schema";

export type DaytimePlanStatus =
  | "roundtrip_available"
  | "no_return_bus"
  | "no_outbound_by_target"
  | "suspended_day"
  | "no_direct_route"
  | "uncovered_route";

export type NoReturnReason = "no_return_on_day" | "no_return_after_target_time";

export interface DaytimePlanQuery {
  originStopName: string;
  facilityId: string;
  dateYmd: string;
  arriveByTime: string;
  returnAfterTime: string;
}

export interface DaytimeDirectLeg {
  tripId: string;
  routeIndex: number;
  routeKey: string;
  routeName: string;
  routeColor: string;
  routeTextColor: string;
  timetablePdfUrl: string;
  serviceDaysLabel: string;
  isCircular: boolean;
  boardStopIndex: number;
  boardStopName: string;
  boardPlatformCode: string;
  alightStopIndex: number;
  alightStopName: string;
  headsign: string;
  departureMinutes: number;
  arrivalMinutes: number;
  durationMinutes: number;
}

export interface NextOperatingRoundTripDate {
  ymd: string;
  weekday: number;
  dayPatternLabel: string;
  outboundCount: number;
  returnCount: number;
}

export interface DaytimePlanResult {
  status: DaytimePlanStatus;
  noReturnReason: NoReturnReason | null;
  query: DaytimePlanQuery;
  dateYmd: string;
  weekday: number;
  dayPatternLabel: string;
  facility: DaytimeFacility;
  originStopIndex: number | null;
  originStopName: string;
  arriveByMinutes: number;
  returnAfterMinutes: number;
  recommendedOutbound: DaytimeDirectLeg | null;
  recommendedReturn: DaytimeDirectLeg | null;
  usableOutboundTrips: DaytimeDirectLeg[];
  usableReturnTrips: DaytimeDirectLeg[];
  nextOperatingDate: NextOperatingRoundTripDate | null;
  uncoveredRoutesForOrigin: string[];
  directRouteNames: string[];
  earliestOutboundArrivalMinutes: number | null;
  latestReturnDepartureMinutes: number | null;
  statusHeading: string;
  statusDescription: string;
}

export {
  describeDayPattern,
  formatMinutesToHHMM,
  formatYmdWithWeekday,
  getJstDateTimeParts,
  isServiceActiveOnDate,
  shiftYmd,
};

/**
 * YYYY-MM-DD 形式の日付を検証し、UTC計算用曜日 (0=日..6=土) を返す。
 */
export function parseYmdWithWeekday(
  ymd: string,
): { ymd: string; weekday: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  const day = Number.parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return {
    ymd: `${m[1]}-${m[2]}-${m[3]}`,
    weekday: dt.getUTCDay(),
  };
}

/**
 * HH:MM 形式時刻文字列を 0:00 からの経過分数へ変換する。
 */
export function parseHHMMToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const hour = Number.parseInt(m[1], 10);
  const minute = Number.parseInt(m[2], 10);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

/**
 * 所要分数（分）を読みやすい日本語テキストへ整形する。
 */
export function formatDurationMinutes(durationMinutes: number): string {
  const safe = Math.max(0, Math.round(durationMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0) {
    return m > 0 ? `${h}時間${m}分` : `${h}時間`;
  }
  return `${m}分`;
}

interface IndexedLegCandidate {
  trip: DaytimeBusTrip;
  leg: DaytimeDirectLeg;
}

function buildFeedPeriodMap(
  dataset: DaytimeBusDataset,
): Map<GtfsFeedId, { validFrom: string; validUntil: string }> {
  const map = new Map<GtfsFeedId, { validFrom: string; validUntil: string }>();
  for (const f of dataset.sources.gtfs.feeds) {
    map.set(f.feedId, { validFrom: f.validFrom, validUntil: f.validUntil });
  }
  return map;
}

/**
 * 1便の停車順リストから、指定の出発停留所集合→到着停留所集合への直通区間を抽出する。
 * 同一ペアでの複数回停車は最短所要時間を採用し、施設複数停留所ヒット時は優先順位と最短時間で1区間を選ぶ。
 */
function extractBestDirectLegFromTrip(params: {
  dataset: DaytimeBusDataset;
  trip: DaytimeBusTrip;
  fromStopSet: ReadonlySet<number>;
  toStopSet: ReadonlySet<number>;
  stopPriorityMap: ReadonlyMap<number, number>;
}): DaytimeDirectLeg | null {
  const { dataset, trip, fromStopSet, toStopSet, stopPriorityMap } = params;
  const route = dataset.routes[trip.routeIndex];
  const service = dataset.services[trip.serviceIndex];
  if (!route || !service) return null;

  // Deduplicate by (boardStopIndex, alightStopIndex) keeping shortest duration
  const pairBest = new Map<
    string,
    {
      boardIdx: number;
      alightIdx: number;
      durationMinutes: number;
    }
  >();

  for (let i = 0; i < trip.stops.length; i++) {
    const board = trip.stops[i];
    if (!fromStopSet.has(board[0])) continue;
    if ((board[5] & DAYTIME_FLAG_CAN_BOARD) === 0) continue;

    for (let j = i + 1; j < trip.stops.length; j++) {
      const alight = trip.stops[j];
      if (!toStopSet.has(alight[0])) continue;
      if ((alight[5] & DAYTIME_FLAG_CAN_ALIGHT) === 0) continue;
      if (board[0] === alight[0]) continue;

      const durationMinutes = alight[1] - board[2];
      if (durationMinutes < 0) continue;

      const pairKey = `${board[0]}|${alight[0]}`;
      const existing = pairBest.get(pairKey);
      if (!existing || durationMinutes < existing.durationMinutes) {
        pairBest.set(pairKey, {
          boardIdx: i,
          alightIdx: j,
          durationMinutes,
        });
      }
    }
  }

  if (pairBest.size === 0) return null;

  const candidates = [...pairBest.values()].sort((a, b) => {
    const boardStopA = trip.stops[a.boardIdx][0];
    const alightStopA = trip.stops[a.alightIdx][0];
    const boardStopB = trip.stops[b.boardIdx][0];
    const alightStopB = trip.stops[b.alightIdx][0];

    const prioA = Math.min(
      stopPriorityMap.get(boardStopA) ?? Number.MAX_SAFE_INTEGER,
      stopPriorityMap.get(alightStopA) ?? Number.MAX_SAFE_INTEGER,
    );
    const prioB = Math.min(
      stopPriorityMap.get(boardStopB) ?? Number.MAX_SAFE_INTEGER,
      stopPriorityMap.get(alightStopB) ?? Number.MAX_SAFE_INTEGER,
    );
    if (prioA !== prioB) return prioA - prioB;
    if (a.durationMinutes !== b.durationMinutes) {
      return a.durationMinutes - b.durationMinutes;
    }
    return trip.stops[a.boardIdx][2] - trip.stops[b.boardIdx][2];
  });

  const best = candidates[0];
  const boardTuple = trip.stops[best.boardIdx];
  const alightTuple = trip.stops[best.alightIdx];
  const boardStop = dataset.stops[boardTuple[0]];
  const alightStop = dataset.stops[alightTuple[0]];
  if (!boardStop || !alightStop) return null;

  const headsign =
    dataset.headsigns[boardTuple[3]] ??
    dataset.headsigns[trip.headsignIndex] ??
    "";
  const boardPlatformCode = dataset.platformCodes[boardTuple[4]] ?? "";

  return {
    tripId: trip.id,
    routeIndex: trip.routeIndex,
    routeKey: route.key,
    routeName: route.name,
    routeColor: route.color,
    routeTextColor: route.textColor,
    timetablePdfUrl: route.timetablePdfUrl,
    serviceDaysLabel: service.daysLabel,
    isCircular: route.isCircular,
    boardStopIndex: boardTuple[0],
    boardStopName: boardStop.name,
    boardPlatformCode,
    alightStopIndex: alightTuple[0],
    alightStopName: alightStop.name,
    headsign,
    departureMinutes: boardTuple[2],
    arrivalMinutes: alightTuple[1],
    durationMinutes: best.durationMinutes,
  };
}

function isTripActiveOnDate(
  dataset: DaytimeBusDataset,
  trip: DaytimeBusTrip,
  feedPeriods: ReadonlyMap<
    GtfsFeedId,
    { validFrom: string; validUntil: string }
  >,
  ymd: string,
  weekday: number,
  activeServiceCache: Map<number, boolean>,
): boolean {
  const route = dataset.routes[trip.routeIndex];
  if (!route) return false;
  const period = feedPeriods.get(route.feedId);
  if (period && (ymd < period.validFrom || ymd > period.validUntil)) {
    return false;
  }

  const cached = activeServiceCache.get(trip.serviceIndex);
  if (cached !== undefined) return cached;
  const svc = dataset.services[trip.serviceIndex];
  const active = svc ? isServiceActiveOnDate(svc, ymd, weekday) : false;
  activeServiceCache.set(trip.serviceIndex, active);
  return active;
}

function sortOutboundLegs(legs: DaytimeDirectLeg[]): DaytimeDirectLeg[] {
  return [...legs].sort((a, b) => {
    if (a.arrivalMinutes !== b.arrivalMinutes) {
      return a.arrivalMinutes - b.arrivalMinutes;
    }
    if (a.departureMinutes !== b.departureMinutes) {
      return b.departureMinutes - a.departureMinutes;
    }
    const rCmp = a.routeName.localeCompare(b.routeName, "ja");
    if (rCmp !== 0) return rCmp;
    return a.tripId.localeCompare(b.tripId, "ja");
  });
}

function sortReturnLegs(legs: DaytimeDirectLeg[]): DaytimeDirectLeg[] {
  return [...legs].sort((a, b) => {
    if (a.departureMinutes !== b.departureMinutes) {
      return a.departureMinutes - b.departureMinutes;
    }
    if (a.arrivalMinutes !== b.arrivalMinutes) {
      return a.arrivalMinutes - b.arrivalMinutes;
    }
    const rCmp = a.routeName.localeCompare(b.routeName, "ja");
    if (rCmp !== 0) return rCmp;
    return a.tripId.localeCompare(b.tripId, "ja");
  });
}

function findNextOperatingRoundTripDate(params: {
  dataset: DaytimeBusDataset;
  allOutbound: readonly IndexedLegCandidate[];
  allReturn: readonly IndexedLegCandidate[];
  feedPeriods: ReadonlyMap<
    GtfsFeedId,
    { validFrom: string; validUntil: string }
  >;
  baseYmd: string;
  requireReturn: boolean;
  maxLookahead?: number;
}): NextOperatingRoundTripDate | null {
  const {
    dataset,
    allOutbound,
    allReturn,
    feedPeriods,
    baseYmd,
    requireReturn,
    maxLookahead = 14,
  } = params;

  for (let delta = 1; delta <= maxLookahead; delta++) {
    const next = shiftYmd(baseYmd, delta);
    const cache = new Map<number, boolean>();
    let outboundCount = 0;
    for (const item of allOutbound) {
      if (
        isTripActiveOnDate(
          dataset,
          item.trip,
          feedPeriods,
          next.ymd,
          next.weekday,
          cache,
        )
      ) {
        outboundCount++;
      }
    }
    if (outboundCount === 0) continue;

    let returnCount = 0;
    for (const item of allReturn) {
      if (
        isTripActiveOnDate(
          dataset,
          item.trip,
          feedPeriods,
          next.ymd,
          next.weekday,
          cache,
        )
      ) {
        returnCount++;
      }
    }
    if (requireReturn && returnCount === 0) continue;

    return {
      ymd: next.ymd,
      weekday: next.weekday,
      dayPatternLabel: describeDayPattern(dataset, next.ymd, next.weekday),
      outboundCount,
      returnCount,
    };
  }

  return null;
}

/**
 * 出発停留所・対象施設・日付・到着希望時刻・帰りの目安時刻から、
 * 乗換えなしの往復バス案内プラン（および使えない便を出さない明確な状態判定）を計算する。
 */
export function planDaytimeRoundTrip(
  dataset: DaytimeBusDataset,
  query: DaytimePlanQuery,
): DaytimePlanResult {
  const facility = dataset.facilities.find((f) => f.id === query.facilityId);
  if (!facility) {
    throw new Error(`Unknown facilityId: ${query.facilityId}`);
  }

  const parsedDate = parseYmdWithWeekday(query.dateYmd);
  if (!parsedDate) {
    throw new Error(`Invalid dateYmd: ${query.dateYmd}`);
  }
  const arriveByMinutes = parseHHMMToMinutes(query.arriveByTime);
  if (arriveByMinutes === null) {
    throw new Error(`Invalid arriveByTime: ${query.arriveByTime}`);
  }
  const returnAfterMinutes = parseHHMMToMinutes(query.returnAfterTime);
  if (returnAfterMinutes === null) {
    throw new Error(`Invalid returnAfterTime: ${query.returnAfterTime}`);
  }

  const { ymd: dateYmd, weekday } = parsedDate;
  const dayPatternLabel = describeDayPattern(dataset, dateYmd, weekday);
  const originStopName = query.originStopName.trim();
  const originStopIndex = dataset.stops.findIndex(
    (s) => s.name === originStopName,
  );

  // 1. Uncovered stop / non-GTFS origin check
  if (originStopIndex < 0) {
    const rawUncovered = Object.hasOwn(dataset.uncoveredStops, originStopName)
      ? dataset.uncoveredStops[originStopName]
      : undefined;
    const uncoveredRoutes = Array.isArray(rawUncovered) ? rawUncovered : [];
    const hasUncoveredRoutes = uncoveredRoutes.length > 0;
    return {
      status: "uncovered_route",
      noReturnReason: null,
      query,
      dateYmd,
      weekday,
      dayPatternLabel,
      facility,
      originStopIndex: null,
      originStopName,
      arriveByMinutes,
      returnAfterMinutes,
      recommendedOutbound: null,
      recommendedReturn: null,
      usableOutboundTrips: [],
      usableReturnTrips: [],
      nextOperatingDate: null,
      uncoveredRoutesForOrigin: uncoveredRoutes,
      directRouteNames: [],
      earliestOutboundArrivalMinutes: null,
      latestReturnDepartureMinutes: null,
      statusHeading: hasUncoveredRoutes
        ? `「${originStopName}」は初版対象12路線外の停留所です`
        : originStopName.length > 0
          ? `「${originStopName}」は本サービスの対象停留所に見つかりません`
          : "出発停留所が選択されていません",
      statusDescription: hasUncoveredRoutes
        ? `「${originStopName}」を発着する路線（${uncoveredRoutes.join("・")}）は初版パイロット12路線に含まれていないため、このページでは時刻案内を行いません。下の公式時刻表・路線図リンクをご確認ください。`
        : "初版ではぐるっとまつもとバスの対象12路線（271停留所）のみを案内しています。対象外路線・JR線・上高地線・高速バス等は下の公式時刻表リンクをご確認ください。",
    };
  }

  // 2. Collect all static direct trips between originStop and facility stops
  const originSet = new Set<number>([originStopIndex]);
  const facilityStopSet = new Set<number>(facility.nearestStopIndices);
  const facilityStopPriorityMap = new Map<number, number>();
  facility.nearestStopIndices.forEach((sIdx, idx) => {
    facilityStopPriorityMap.set(sIdx, idx);
  });

  const allOutbound: IndexedLegCandidate[] = [];
  const allReturnRaw: DaytimeBusTrip[] = [];
  const directRouteNameSet = new Set<string>();

  for (const trip of dataset.trips) {
    const outLeg = extractBestDirectLegFromTrip({
      dataset,
      trip,
      fromStopSet: originSet,
      toStopSet: facilityStopSet,
      stopPriorityMap: facilityStopPriorityMap,
    });
    if (outLeg) {
      allOutbound.push({ trip, leg: outLeg });
      directRouteNameSet.add(outLeg.routeName);
    }

    const retLegDefault = extractBestDirectLegFromTrip({
      dataset,
      trip,
      fromStopSet: facilityStopSet,
      toStopSet: originSet,
      stopPriorityMap: facilityStopPriorityMap,
    });
    if (retLegDefault) {
      allReturnRaw.push(trip);
      directRouteNameSet.add(retLegDefault.routeName);
    }
  }

  const allReturn: IndexedLegCandidate[] = allReturnRaw.flatMap((trip) => {
    const leg = extractBestDirectLegFromTrip({
      dataset,
      trip,
      fromStopSet: facilityStopSet,
      toStopSet: originSet,
      stopPriorityMap: facilityStopPriorityMap,
    });
    return leg ? [{ trip, leg }] : [];
  });

  const directRouteNames = [...directRouteNameSet].sort((a, b) =>
    a.localeCompare(b, "ja"),
  );

  // 3. No direct route in the 12-route network
  if (allOutbound.length === 0) {
    const isSameStop = facilityStopSet.has(originStopIndex);
    return {
      status: "no_direct_route",
      noReturnReason: null,
      query,
      dateYmd,
      weekday,
      dayPatternLabel,
      facility,
      originStopIndex,
      originStopName,
      arriveByMinutes,
      returnAfterMinutes,
      recommendedOutbound: null,
      recommendedReturn: null,
      usableOutboundTrips: [],
      usableReturnTrips: [],
      nextOperatingDate: null,
      uncoveredRoutesForOrigin: [],
      directRouteNames,
      earliestOutboundArrivalMinutes: null,
      latestReturnDepartureMinutes: null,
      statusHeading: isSameStop
        ? `出発停留所と「${facility.name}」の最寄り停留所が同じです`
        : `「${originStopName}」から「${facility.name}」への乗換えなし直通バスはありません`,
      statusDescription: isSameStop
        ? `「${originStopName}」は目的地の最寄り停留所そのものです。別の出発停留所を選んでください。`
        : `対象12路線の範囲では「${originStopName}」と最寄り停留所（${facility.nearestStopNames.join("／")}）を1本で結ぶ路線がありません。初版は乗換え経路および未収録22路線に対応していないため、公式路線図・時刻表をご確認ください。`,
    };
  }

  // 4. Filter by selected date (calendar + exceptions + feed valid period)
  const feedPeriods = buildFeedPeriodMap(dataset);
  const activeServiceCache = new Map<number, boolean>();

  const activeOutbound = sortOutboundLegs(
    allOutbound
      .filter((item) =>
        isTripActiveOnDate(
          dataset,
          item.trip,
          feedPeriods,
          dateYmd,
          weekday,
          activeServiceCache,
        ),
      )
      .map((item) => item.leg),
  );

  const activeReturnRaw = allReturnRaw.filter((trip) =>
    isTripActiveOnDate(
      dataset,
      trip,
      feedPeriods,
      dateYmd,
      weekday,
      activeServiceCache,
    ),
  );
  const activeReturnDefault = sortReturnLegs(
    activeReturnRaw.flatMap((trip) => {
      const leg = extractBestDirectLegFromTrip({
        dataset,
        trip,
        fromStopSet: facilityStopSet,
        toStopSet: originSet,
        stopPriorityMap: facilityStopPriorityMap,
      });
      return leg ? [leg] : [];
    }),
  );

  // 5. Suspended day (out of period or no active outbound trip on date)
  if (activeOutbound.length === 0) {
    const nextOperatingDate = findNextOperatingRoundTripDate({
      dataset,
      allOutbound,
      allReturn,
      feedPeriods,
      baseYmd: dateYmd,
      requireReturn: allReturn.length > 0,
    });
    const nextHint = nextOperatingDate
      ? `次回運行予定は ${formatYmdWithWeekday(nextOperatingDate.ymd, nextOperatingDate.weekday)}（${nextOperatingDate.dayPatternLabel}・往路${nextOperatingDate.outboundCount}本／復路${nextOperatingDate.returnCount}本）です。`
      : "選択日はダイヤ有効期間外または今後14日間の運行予定がありません。";

    return {
      status: "suspended_day",
      noReturnReason: null,
      query,
      dateYmd,
      weekday,
      dayPatternLabel,
      facility,
      originStopIndex,
      originStopName,
      arriveByMinutes,
      returnAfterMinutes,
      recommendedOutbound: null,
      recommendedReturn: null,
      usableOutboundTrips: [],
      usableReturnTrips: [],
      nextOperatingDate,
      uncoveredRoutesForOrigin: [],
      directRouteNames,
      earliestOutboundArrivalMinutes: null,
      latestReturnDepartureMinutes: null,
      statusHeading: `${formatYmdWithWeekday(dateYmd, weekday)}は対象直通便の運休日です`,
      statusDescription: `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）は「${directRouteNames.join("・")}」で ${originStopName} → ${facility.nearestStopNames.join("／")} の運行がないため、便を表示しません。${nextHint}`,
    };
  }

  // 6. Outbound target time check
  const earliestOutboundArrivalMinutes = activeOutbound[0].arrivalMinutes;
  const matchingOutbound = activeOutbound.filter(
    (leg) => leg.arrivalMinutes <= arriveByMinutes,
  );

  if (matchingOutbound.length === 0) {
    return {
      status: "no_outbound_by_target",
      noReturnReason: null,
      query,
      dateYmd,
      weekday,
      dayPatternLabel,
      facility,
      originStopIndex,
      originStopName,
      arriveByMinutes,
      returnAfterMinutes,
      recommendedOutbound: null,
      recommendedReturn: null,
      usableOutboundTrips: [],
      usableReturnTrips: [],
      nextOperatingDate: null,
      uncoveredRoutesForOrigin: [],
      directRouteNames,
      earliestOutboundArrivalMinutes,
      latestReturnDepartureMinutes:
        activeReturnDefault.length > 0
          ? activeReturnDefault[activeReturnDefault.length - 1].departureMinutes
          : null,
      statusHeading: `到着希望時刻（${formatMinutesToHHMM(arriveByMinutes)}まで）に間に合う往路便がありません`,
      statusDescription: `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）の最も早い到着便は ${formatMinutesToHHMM(earliestOutboundArrivalMinutes)} 着です。到着希望時刻を遅らせるか、別の日付・出発停留所でお試しください。`,
    };
  }

  // 7. Find feasible (outbound, return) round-trip pairs
  const getReturnLegsAlignedToOutbound = (
    outboundLeg: DaytimeDirectLeg,
  ): DaytimeDirectLeg[] => {
    const preferredPriority = new Map<number, number>(facilityStopPriorityMap);
    preferredPriority.set(outboundLeg.alightStopIndex, -1);
    return sortReturnLegs(
      activeReturnRaw.flatMap((trip) => {
        const leg = extractBestDirectLegFromTrip({
          dataset,
          trip,
          fromStopSet: facilityStopSet,
          toStopSet: originSet,
          stopPriorityMap: preferredPriority,
        });
        return leg ? [leg] : [];
      }),
    );
  };

  // Filter outbound candidates to those with at least one feasible return,
  // and select the outbound closest to arriveByMinutes (latest arrival <= arriveByMinutes)
  const feasiblePairs: Array<{
    outbound: DaytimeDirectLeg;
    returns: DaytimeDirectLeg[];
  }> = [];

  for (const outCandidate of matchingOutbound) {
    const alignedReturns = getReturnLegsAlignedToOutbound(outCandidate);
    const usableReturns = alignedReturns.filter(
      (ret) =>
        ret.departureMinutes >= returnAfterMinutes &&
        ret.departureMinutes > outCandidate.arrivalMinutes,
    );
    if (usableReturns.length > 0) {
      feasiblePairs.push({
        outbound: outCandidate,
        returns: usableReturns,
      });
    }
  }

  // 8. Round-trip available (only expose outbound alternatives that can complete a round trip)
  if (feasiblePairs.length > 0) {
    const bestPair = feasiblePairs[feasiblePairs.length - 1];
    const matchedOutbound = bestPair.outbound;
    const matchedReturnTrips = bestPair.returns;
    const recommendedReturn = matchedReturnTrips[0];
    return {
      status: "roundtrip_available",
      noReturnReason: null,
      query,
      dateYmd,
      weekday,
      dayPatternLabel,
      facility,
      originStopIndex,
      originStopName,
      arriveByMinutes,
      returnAfterMinutes,
      recommendedOutbound: matchedOutbound,
      recommendedReturn,
      usableOutboundTrips: feasiblePairs.map((pair) => pair.outbound),
      usableReturnTrips: matchedReturnTrips,
      nextOperatingDate: null,
      uncoveredRoutesForOrigin: [],
      directRouteNames,
      earliestOutboundArrivalMinutes,
      latestReturnDepartureMinutes:
        activeReturnDefault.length > 0
          ? activeReturnDefault[activeReturnDefault.length - 1].departureMinutes
          : null,
      statusHeading: `往復直通バスが見つかりました（${matchedOutbound.routeName}）`,
      statusDescription: `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）に ${originStopName} から乗換えなしで往復できます。`,
    };
  }

  // 9. No usable return bus: distinguish no_return_on_day vs no_return_after_target_time
  const candidateOutbound = matchingOutbound[matchingOutbound.length - 1];
  const latestReturnDepartureMinutes =
    activeReturnDefault.length > 0
      ? activeReturnDefault[activeReturnDefault.length - 1].departureMinutes
      : null;

  const noReturnReason: NoReturnReason =
    latestReturnDepartureMinutes === null ||
    latestReturnDepartureMinutes <= candidateOutbound.arrivalMinutes
      ? "no_return_on_day"
      : "no_return_after_target_time";

  const statusHeading =
    noReturnReason === "no_return_on_day"
      ? "行きは運行していますが、この時間帯の後に乗れる帰りの直通便がありません"
      : `帰りの目安時刻（${formatMinutesToHHMM(returnAfterMinutes)}以降）に出発する復路便がありません`;

  let statusDescription: string;
  if (
    latestReturnDepartureMinutes === null ||
    latestReturnDepartureMinutes <= candidateOutbound.arrivalMinutes
  ) {
    statusDescription =
      latestReturnDepartureMinutes === null
        ? `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）は復路直通便の運行がありません。使えない復路は案内しません。`
        : `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）の最終復路は ${formatMinutesToHHMM(latestReturnDepartureMinutes)} 発のため、${formatMinutesToHHMM(candidateOutbound.arrivalMinutes)} 着の往路後はバスで帰れません。`;
  } else {
    statusDescription = `${formatYmdWithWeekday(dateYmd, weekday)}（${dayPatternLabel}）の最終復路は ${formatMinutesToHHMM(latestReturnDepartureMinutes)} 発で、${formatMinutesToHHMM(returnAfterMinutes)} 以降の復路便がありません。帰りの目安時刻を早めて確認してください。`;
  }

  return {
    status: "no_return_bus",
    noReturnReason,
    query,
    dateYmd,
    weekday,
    dayPatternLabel,
    facility,
    originStopIndex,
    originStopName,
    arriveByMinutes,
    returnAfterMinutes,
    recommendedOutbound: candidateOutbound,
    recommendedReturn: null,
    usableOutboundTrips: matchingOutbound,
    usableReturnTrips: [],
    nextOperatingDate: null,
    uncoveredRoutesForOrigin: [],
    directRouteNames,
    earliestOutboundArrivalMinutes,
    latestReturnDepartureMinutes,
    statusHeading,
    statusDescription,
  };
}
