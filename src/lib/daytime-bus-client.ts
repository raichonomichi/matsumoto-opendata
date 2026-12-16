import {
  type DaytimePlanQuery,
  type DaytimePlanResult,
  type DaytimePlanStatus,
  formatDurationMinutes,
  formatMinutesToHHMM,
  formatYmdWithWeekday,
  parseHHMMToMinutes,
  parseYmdWithWeekday,
  planDaytimeRoundTrip,
} from "./daytime-bus-engine";
import type { DaytimeBusDataset } from "./daytime-bus-schema";

export interface DaytimeDemoPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly badgeText: string;
  readonly query: DaytimePlanQuery;
}

export const DAYTIME_DEMO_PRESETS: readonly DaytimeDemoPreset[] = [
  {
    id: "weekday-hospital",
    label: "平日・通院（信大病院）",
    summary: "松本駅お城口 → 信州大学医学部附属病院（9:10着まで / 11:30帰り）",
    badgeText: "往復可",
    query: {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:10",
      returnAfterTime: "11:30",
    },
  },
  {
    id: "weekend-shopping",
    label: "休日・買い物（イオンモール）",
    summary: "松本駅お城口 → イオンモール松本（日曜 10:30着まで / 12:00帰り）",
    badgeText: "往復可",
    query: {
      originStopName: "松本駅お城口",
      facilityId: "aeon-mall-matsumoto",
      dateYmd: "2026-12-06",
      arriveByTime: "10:30",
      returnAfterTime: "12:00",
    },
  },
  {
    id: "suspended-day",
    label: "運休日（日曜・イオン南松本）",
    summary: "松本駅アルプス口 → イオン南松本店（日曜は南部循環線が運休）",
    badgeText: "運休日",
    query: {
      originStopName: "松本駅アルプス口",
      facilityId: "aeon-minami-matsumoto",
      dateYmd: "2026-12-06",
      arriveByTime: "11:00",
      returnAfterTime: "13:00",
    },
  },
  {
    id: "no-return-bus",
    label: "帰り便なし（月曜午後・ツルヤ）",
    summary:
      "バスターミナル北 → ツルヤ 並柳店（最終復路12:02後のため帰れない）",
    badgeText: "帰りなし",
    query: {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-07",
      arriveByTime: "15:00",
      returnAfterTime: "15:30",
    },
  },
  {
    id: "uncovered-route",
    label: "未収録路線（浅間温泉発）",
    summary: "浅間温泉 → 信州大学医学部附属病院（対象12路線外）",
    badgeText: "未収録",
    query: {
      originStopName: "浅間温泉",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:30",
      returnAfterTime: "11:30",
    },
  },
];

export interface StatusPresentationMeta {
  readonly badgeLabel: string;
  readonly containerClass: string;
  readonly badgeClass: string;
}

export const STATUS_PRESENTATION: Record<
  DaytimePlanStatus,
  StatusPresentationMeta
> = {
  roundtrip_available: {
    badgeLabel: "乗換えなし往復可",
    containerClass: "border-emerald-300 bg-emerald-50/70 text-emerald-950",
    badgeClass: "bg-emerald-600 text-white",
  },
  no_return_bus: {
    badgeLabel: "帰りの便なし",
    containerClass: "border-rose-300 bg-rose-50/80 text-rose-950",
    badgeClass: "bg-rose-600 text-white",
  },
  no_outbound_by_target: {
    badgeLabel: "希望時刻に間に合う往路なし",
    containerClass: "border-amber-300 bg-amber-50/80 text-amber-950",
    badgeClass: "bg-amber-600 text-white",
  },
  suspended_day: {
    badgeLabel: "運休日・期間外",
    containerClass: "border-slate-300 bg-slate-100/90 text-slate-900",
    badgeClass: "bg-slate-700 text-white",
  },
  no_direct_route: {
    badgeLabel: "直通路線なし",
    containerClass: "border-slate-300 bg-slate-100/90 text-slate-900",
    badgeClass: "bg-slate-600 text-white",
  },
  uncovered_route: {
    badgeLabel: "初版未収録路線・停留所",
    containerClass: "border-violet-300 bg-violet-50/80 text-violet-950",
    badgeClass: "bg-violet-700 text-white",
  },
};

export const MAX_ORIGIN_STOP_NAME_LENGTH = 100;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export interface SafePlanOutcome {
  ok: boolean;
  errorMessage: string | null;
  result: DaytimePlanResult | null;
}

/**
 * フォーム入力値を検証した上で planDaytimeRoundTrip を安全に実行する。
 */
export function evaluatePlanSafely(
  dataset: DaytimeBusDataset,
  query: DaytimePlanQuery,
): SafePlanOutcome {
  const trimmedOrigin = query.originStopName.trim();
  if (
    trimmedOrigin.length > MAX_ORIGIN_STOP_NAME_LENGTH ||
    hasControlChars(trimmedOrigin)
  ) {
    return {
      ok: false,
      errorMessage: `出発停留所は${MAX_ORIGIN_STOP_NAME_LENGTH}文字以内の有効な停留所名で入力してください。`,
      result: null,
    };
  }
  if (!dataset.facilities.some((f) => f.id === query.facilityId)) {
    return {
      ok: false,
      errorMessage: "目的地施設をリストから選択してください。",
      result: null,
    };
  }
  if (!parseYmdWithWeekday(query.dateYmd)) {
    return {
      ok: false,
      errorMessage: "利用日は YYYY-MM-DD 形式で正しい日付を入力してください。",
      result: null,
    };
  }
  if (parseHHMMToMinutes(query.arriveByTime) === null) {
    return {
      ok: false,
      errorMessage: "到着希望時刻は HH:MM 形式で入力してください。",
      result: null,
    };
  }
  if (parseHHMMToMinutes(query.returnAfterTime) === null) {
    return {
      ok: false,
      errorMessage: "帰りの目安時刻は HH:MM 形式で入力してください。",
      result: null,
    };
  }

  return {
    ok: true,
    errorMessage: null,
    result: planDaytimeRoundTrip(dataset, query),
  };
}

/**
 * 外部リンクとして安全な http / https URL のみ許可する。
 */
export function sanitizeExternalHref(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    // fallback below
  }
  return "#";
}

/**
 * 乗車停留所・のりば番号の表示用テキストを組み立てる。
 */
export function formatStopWithPlatform(
  stopName: string,
  platformCode: string,
): string {
  return platformCode.trim().length > 0
    ? `${stopName}（${platformCode.trim()}番のりば）`
    : stopName;
}

/**
 * 選択可能な全出発停留所名（対象271停留所 + 未収録停留所）を日本語順・重複なしで返す。
 */
export function collectAllOriginSuggestionNames(
  dataset: DaytimeBusDataset,
): Array<{ name: string; isPilot: boolean }> {
  const seen = new Set<string>();
  const items: Array<{ name: string; isPilot: boolean }> = [];

  for (const stop of dataset.stops) {
    if (!seen.has(stop.name)) {
      seen.add(stop.name);
      items.push({ name: stop.name, isPilot: true });
    }
  }
  for (const name of Object.keys(dataset.uncoveredStops)) {
    if (!seen.has(name)) {
      seen.add(name);
      items.push({ name, isPilot: false });
    }
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

/**
 * URL クエリパラメータ（origin, facility, date, arrive, return, preset）から初期検索条件を解決する。
 */
export function resolveInitialQueryFromParams(
  params: URLSearchParams,
  dataset: DaytimeBusDataset,
  fallbackDateYmd: string,
): DaytimePlanQuery {
  const presetId = params.get("preset");
  if (presetId) {
    const matchedPreset = DAYTIME_DEMO_PRESETS.find((p) => p.id === presetId);
    if (matchedPreset) {
      return { ...matchedPreset.query };
    }
  }

  const base = DAYTIME_DEMO_PRESETS[0].query;
  const facilityParam = params.get("facility");
  const facilityId =
    facilityParam && dataset.facilities.some((f) => f.id === facilityParam)
      ? facilityParam
      : base.facilityId;

  const dateParam = params.get("date");
  const dateYmd =
    dateParam && parseYmdWithWeekday(dateParam) ? dateParam : fallbackDateYmd;

  const arriveParam = params.get("arrive");
  const arriveByTime =
    arriveParam && parseHHMMToMinutes(arriveParam) !== null
      ? arriveParam
      : base.arriveByTime;

  const returnParam = params.get("return");
  const returnAfterTime =
    returnParam && parseHHMMToMinutes(returnParam) !== null
      ? returnParam
      : base.returnAfterTime;

  const originParam = params.get("origin");
  const trimmedOrigin = originParam !== null ? originParam.trim() : "";
  const originStopName =
    trimmedOrigin.length > 0 &&
    trimmedOrigin.length <= MAX_ORIGIN_STOP_NAME_LENGTH &&
    !hasControlChars(trimmedOrigin)
      ? trimmedOrigin
      : base.originStopName;

  return {
    originStopName,
    facilityId,
    dateYmd,
    arriveByTime,
    returnAfterTime,
  };
}

export { formatDurationMinutes, formatMinutesToHHMM, formatYmdWithWeekday };
