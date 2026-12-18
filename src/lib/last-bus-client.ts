import {
  type CountdownCardItem,
  type CountdownStatus,
  getJstDateTimeParts,
  isServiceActiveOnDate,
  type JstDateTimeParts,
  parseJstDateTimeInput,
  type SelectionTarget,
  shiftYmd,
} from "./last-bus-engine";
import type {
  LastBusDataset,
  LastBusService,
  LastBusStop,
} from "./last-bus-schema";

export const PIN_STORAGE_KEY = "modata:last-bus:pins:v1";
export const DEFAULT_PRESET_ID = "matsumoto-station-area";
export const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

export type LastBusViewMode = "stop" | "routes";
export type LastBusStatusFilter = "all" | "active" | "within60" | "pinned";
export type LastBusSortOrder = "urgent" | "latest" | "next" | "route";
export type LastBusSimPresetKey =
  | "now"
  | "tonight-20"
  | "tonight-21"
  | "weekday-1930"
  | "holiday-1930";
export type LastBusSimPreset = LastBusSimPresetKey | "custom";

export interface StatusBadgePresentation {
  readonly label: string;
  readonly badgeClass: string;
  readonly timerClass: string;
}

export const STATUS_BADGE_MAP: Record<
  CountdownStatus,
  StatusBadgePresentation
> = {
  imminent: {
    label: "まもなく終バス（30分以内）",
    badgeClass: "bg-rose-50 text-rose-800 ring-rose-200",
    timerClass: "text-rose-700",
  },
  soon: {
    label: "あと1時間以内",
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-200",
    timerClass: "text-amber-700",
  },
  running: {
    label: "運行中",
    badgeClass: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    timerClass: "text-alps-950",
  },
  ended: {
    label: "本日終了",
    badgeClass: "bg-slate-100 text-slate-600 ring-slate-200",
    timerClass: "text-slate-500",
  },
  suspended: {
    label: "本日運休",
    badgeClass: "bg-slate-100 text-slate-500 ring-slate-200",
    timerClass: "text-slate-500",
  },
};

export interface LastBusUrlState {
  viewMode: LastBusViewMode;
  activePresetId: string | null;
  activeStopIndex: number | null;
  selectedRouteKey: string;
  simDateTime: Date | null;
  activeSimPreset: LastBusSimPreset;
}

export interface LastBusFilterCriteria {
  viewMode: LastBusViewMode;
  selectedRouteKey: string;
  feedFilter: string;
  statusFilter: LastBusStatusFilter;
  keywordFilter: string;
  sortOrder: LastBusSortOrder;
  pinFirst: boolean;
  pinnedKeys: ReadonlySet<string>;
}

export interface StopSearchSuggestion {
  readonly idx: number;
  readonly name: string;
  readonly routeCount: number;
}

const STATUS_RANK: Record<CountdownStatus, number> = {
  imminent: 0,
  soon: 1,
  running: 2,
  ended: 3,
  suspended: 4,
};

const SIM_PRESET_KEYS = new Set<string>([
  "now",
  "tonight-20",
  "tonight-21",
  "weekday-1930",
  "holiday-1930",
]);

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * HTML 文字列に埋め込むテキストをエスケープする。
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * localStorage から読み込んだピン留めJSON文字列を安全に Set へ復元する。
 */
export function parsePinnedKeys(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

/**
 * 日時シミュレーションプリセットの識別子かどうかを判定する。
 */
export function isLastBusSimPresetKey(
  value: string,
): value is LastBusSimPresetKey {
  return SIM_PRESET_KEYS.has(value);
}

/**
 * 現在の表示モード・停留所・プリセット状態から評価対象の SelectionTarget を返す。
 */
export function resolveSelectionTarget(
  dataset: Pick<LastBusDataset, "presets" | "stops">,
  state: Pick<
    LastBusUrlState,
    "viewMode" | "activePresetId" | "activeStopIndex"
  >,
): SelectionTarget {
  if (state.viewMode === "routes") {
    return { kind: "all_routes" };
  }
  if (
    state.activeStopIndex !== null &&
    state.activeStopIndex >= 0 &&
    dataset.stops[state.activeStopIndex]
  ) {
    return { kind: "stop", stopIndex: state.activeStopIndex };
  }
  return {
    kind: "preset",
    presetId:
      state.activePresetId ?? dataset.presets[0]?.id ?? DEFAULT_PRESET_ID,
  };
}

/**
 * URL クエリパラメータ（mode, stop, route, at）から画面の初期状態を復元する。
 */
export function parseLastBusUrlParams(
  params: URLSearchParams,
  dataset: Pick<LastBusDataset, "presets" | "stops" | "routes">,
): LastBusUrlState {
  let viewMode: LastBusViewMode = "stop";
  let activePresetId: string | null =
    dataset.presets[0]?.id ?? DEFAULT_PRESET_ID;
  let activeStopIndex: number | null = null;
  let selectedRouteKey = "all";
  let simDateTime: Date | null = null;
  let activeSimPreset: LastBusSimPreset = "now";

  const modeParam = params.get("mode");
  const stopParam = params.get("stop");
  const routeParam = params.get("route");
  const atParam = params.get("at");

  if (modeParam === "routes") {
    viewMode = "routes";
    if (routeParam && dataset.routes.some((r) => r.key === routeParam)) {
      selectedRouteKey = routeParam;
    }
  } else if (stopParam) {
    const preset = dataset.presets.find((p) => p.id === stopParam);
    if (preset) {
      activePresetId = preset.id;
      activeStopIndex = null;
    } else {
      const idx = dataset.stops.findIndex((s) => s.name === stopParam);
      if (idx >= 0) {
        activeStopIndex = idx;
        activePresetId = null;
      }
    }
  }

  if (atParam) {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(atParam);
    if (m) {
      const parsed = parseJstDateTimeInput(m[1], m[2]);
      if (parsed) {
        simDateTime = parsed;
        activeSimPreset = "custom";
      }
    }
  }

  return {
    viewMode,
    activePresetId,
    activeStopIndex,
    selectedRouteKey,
    simDateTime,
    activeSimPreset,
  };
}

/**
 * 現在の表示状態（mode, stop, route, at）を URLSearchParams へ書き戻す。
 */
export function applyLastBusStateToUrlParams(
  params: URLSearchParams,
  state: Pick<
    LastBusUrlState,
    | "viewMode"
    | "activePresetId"
    | "activeStopIndex"
    | "selectedRouteKey"
    | "simDateTime"
  >,
  dataset: Pick<LastBusDataset, "stops">,
): void {
  params.delete("stop");
  params.delete("mode");
  params.delete("route");
  params.delete("at");

  if (state.viewMode === "routes") {
    params.set("mode", "routes");
    if (state.selectedRouteKey !== "all") {
      params.set("route", state.selectedRouteKey);
    }
  } else if (
    state.activeStopIndex !== null &&
    state.activeStopIndex >= 0 &&
    dataset.stops[state.activeStopIndex]
  ) {
    params.set("stop", dataset.stops[state.activeStopIndex].name);
  } else if (
    state.activePresetId &&
    state.activePresetId !== DEFAULT_PRESET_ID
  ) {
    params.set("stop", state.activePresetId);
  }

  if (state.simDateTime) {
    const jst = getJstDateTimeParts(state.simDateTime);
    params.set("at", `${jst.ymd}T${pad2(jst.hour)}:${pad2(jst.minute)}`);
  }
}

/**
 * 指定基準日から14日以内で直近の平日ダイヤまたは土休日ダイヤ適用日（YYYY-MM-DD）を探索する。
 */
export function findTargetDateForPreset(
  services: readonly LastBusService[],
  presetType: "weekday" | "holiday",
  now: Date,
): string {
  const todayJst = getJstDateTimeParts(now);
  const serviceKey =
    presetType === "weekday"
      ? "guruttomatsumotobus1:平日"
      : "guruttomatsumotobus1:土休日";
  const targetSvc = services.find((s) => s.key === serviceKey);

  if (!targetSvc) {
    return todayJst.ymd;
  }

  for (let delta = 0; delta <= 14; delta++) {
    const d = shiftYmd(todayJst.ymd, delta);
    if (isServiceActiveOnDate(targetSvc, d.ymd, d.weekday)) {
      return d.ymd;
    }
  }
  return todayJst.ymd;
}

/**
 * 日時シミュレーションプリセットに応じた JST 基準の Date を返す（"now" の場合は null）。
 */
export function resolveSimulationPresetDateTime(
  presetKey: LastBusSimPresetKey,
  services: readonly LastBusService[],
  now: Date,
): Date | null {
  if (presetKey === "now") {
    return null;
  }
  const todayYmd = getJstDateTimeParts(now).ymd;
  if (presetKey === "tonight-20") {
    return parseJstDateTimeInput(todayYmd, "20:00");
  }
  if (presetKey === "tonight-21") {
    return parseJstDateTimeInput(todayYmd, "21:00");
  }
  if (presetKey === "weekday-1930") {
    const ymd = findTargetDateForPreset(services, "weekday", now);
    return parseJstDateTimeInput(ymd, "19:30");
  }
  const ymd = findTargetDateForPreset(services, "holiday", now);
  return parseJstDateTimeInput(ymd, "19:30");
}

/**
 * 再描画判定用の状態バケット文字列を返す。
 */
export function getStatusBucket(
  item: Pick<CountdownCardItem, "status" | "nextDepartureMinutes">,
): string {
  return `${item.status}:${item.nextDepartureMinutes ?? "none"}`;
}

/**
 * ボード項目配列から key -> 状態バケットのマップを構築する。
 */
export function buildStatusBucketMap(
  items: readonly Pick<
    CountdownCardItem,
    "key" | "status" | "nextDepartureMinutes"
  >[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    map.set(item.key, getStatusBucket(item));
  }
  return map;
}

/**
 * 日付または各項目の状態バケットが前回描画時から変化したか判定する。
 */
export function hasBoardBucketsChanged(
  prevYmd: string,
  prevBuckets: ReadonlyMap<string, string>,
  nextYmd: string,
  nextBuckets: ReadonlyMap<string, string>,
): boolean {
  if (prevYmd !== nextYmd) return true;
  if (prevBuckets.size !== nextBuckets.size) return true;
  for (const [k, v] of nextBuckets) {
    if (prevBuckets.get(k) !== v) {
      return true;
    }
  }
  return false;
}

/**
 * フィルタ条件・キーワード・ピン留め優先・並び順に基づいて発車標項目を絞り込み並び替える。
 */
export function filterAndSortCountdownItems(
  items: readonly CountdownCardItem[],
  criteria: LastBusFilterCriteria,
): CountdownCardItem[] {
  const kw = criteria.keywordFilter.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (
      criteria.viewMode === "routes" &&
      criteria.selectedRouteKey !== "all" &&
      item.routeKey !== criteria.selectedRouteKey
    ) {
      return false;
    }
    if (criteria.feedFilter !== "all" && item.feedId !== criteria.feedFilter) {
      return false;
    }
    if (criteria.statusFilter === "active") {
      if (item.remainingSeconds === null) return false;
    } else if (criteria.statusFilter === "within60") {
      if (item.remainingSeconds === null || item.remainingSeconds > 3600) {
        return false;
      }
    } else if (criteria.statusFilter === "pinned") {
      if (!criteria.pinnedKeys.has(item.key)) return false;
    }
    if (kw) {
      const hay = [
        item.routeName,
        item.stopName,
        item.headsign,
        item.platformCode ? `${item.platformCode}番` : "",
        item.feedLabel,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (criteria.pinFirst) {
      const pa = criteria.pinnedKeys.has(a.key) ? 0 : 1;
      const pb = criteria.pinnedKeys.has(b.key) ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }

    if (criteria.sortOrder === "latest") {
      const aActive = a.remainingSeconds !== null ? 0 : 1;
      const bActive = b.remainingSeconds !== null ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      const la = a.lastDepartureMinutes ?? -1;
      const lb = b.lastDepartureMinutes ?? -1;
      if (lb !== la) return lb - la;
    } else if (criteria.sortOrder === "next") {
      const na = a.nextDepartureMinutes ?? 99999;
      const nb = b.nextDepartureMinutes ?? 99999;
      if (na !== nb) return na - nb;
    } else if (criteria.sortOrder === "route") {
      const rCmp = a.routeName.localeCompare(b.routeName, "ja");
      if (rCmp !== 0) return rCmp;
      const sCmp = a.stopName.localeCompare(b.stopName, "ja");
      if (sCmp !== 0) return sCmp;
    } else {
      const sr = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (sr !== 0) return sr;
      if (a.remainingSeconds !== null && b.remainingSeconds !== null) {
        if (a.remainingSeconds !== b.remainingSeconds) {
          return a.remainingSeconds - b.remainingSeconds;
        }
      }
      const la = a.lastDepartureMinutes ?? -1;
      const lb = b.lastDepartureMinutes ?? -1;
      if (lb !== la) return lb - la;
    }

    const rCmp = a.routeName.localeCompare(b.routeName, "ja");
    if (rCmp !== 0) return rCmp;
    return a.headsign.localeCompare(b.headsign, "ja");
  });
}

/**
 * 停留所名検索クエリに一致する候補を前方一致・乗り入れ路線数順で最大 limit 件返す。
 */
export function searchStopSuggestions(
  stops: readonly Pick<LastBusStop, "name" | "routeCount">[],
  query: string,
  limit = 12,
): StopSearchSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q || limit <= 0) return [];

  const matches: StopSearchSuggestion[] = [];
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    if (s.name.toLowerCase().includes(q)) {
      matches.push({ idx: i, name: s.name, routeCount: s.routeCount });
    }
  }

  matches.sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    if (b.routeCount !== a.routeCount) return b.routeCount - a.routeCount;
    return a.name.localeCompare(b.name, "ja");
  });

  return matches.slice(0, limit);
}

/**
 * 距離（km）を表示用テキスト（1km未満は m、以上は km 小数1桁）へ整形する。
 */
export function formatDistanceLabel(distanceKm: number): string {
  return distanceKm < 1
    ? `約${Math.round(distanceKm * 1000)}m`
    : `約${distanceKm.toFixed(1)}km`;
}

/**
 * ライブ時計表示用ラベル（YYYY/MM/DD (曜) HH:MM:SS JST）を組み立てる。
 */
export function formatLiveClockLabel(jst: JstDateTimeParts): string {
  return `${jst.year}/${pad2(jst.month)}/${pad2(jst.day)} (${WEEKDAY_JA[jst.weekday]}) ${pad2(jst.hour)}:${pad2(jst.minute)}:${pad2(jst.second)} JST`;
}

/**
 * 日時シミュレーションバナー用テキストを組み立てる。
 */
export function formatSimBannerLabel(jst: JstDateTimeParts): string {
  return `日時シミュレーション中: ${jst.ymd} (${WEEKDAY_JA[jst.weekday]}) ${pad2(jst.hour)}:${pad2(jst.minute)} JST 基準の終バスを表示しています。`;
}

/**
 * 選択中のプリセットまたは個別停留所の説明文を返す。
 */
export function resolvePresetDescription(
  dataset: Pick<LastBusDataset, "presets" | "stops">,
  state: Pick<LastBusUrlState, "activeStopIndex" | "activePresetId">,
): string {
  if (
    state.activeStopIndex !== null &&
    state.activeStopIndex >= 0 &&
    dataset.stops[state.activeStopIndex]
  ) {
    const stop = dataset.stops[state.activeStopIndex];
    return `停留所「${stop.name}」（乗り入れ ${stop.routeCount} 路線）から出発するすべての便・終バスを表示しています。`;
  }
  const preset =
    dataset.presets.find((p) => p.id === state.activePresetId) ??
    dataset.presets[0];
  return preset?.description ?? "";
}

/**
 * 現在表示対象の見出しラベル（表示中: ...）を返す。
 */
export function resolveActiveScopeLabel(
  dataset: Pick<LastBusDataset, "presets" | "stops" | "routes" | "stats">,
  state: Pick<
    LastBusUrlState,
    "viewMode" | "activeStopIndex" | "activePresetId" | "selectedRouteKey"
  >,
): string {
  if (state.viewMode !== "stop") {
    if (state.selectedRouteKey !== "all") {
      const r = dataset.routes.find((rt) => rt.key === state.selectedRouteKey);
      return `表示中: ${r?.name ?? "路線指定"}（全起点）`;
    }
    return `表示中: 全${dataset.stats.routeCount}路線（起点・方面別）`;
  }
  if (
    state.activeStopIndex !== null &&
    state.activeStopIndex >= 0 &&
    dataset.stops[state.activeStopIndex]
  ) {
    return `表示中: ${dataset.stops[state.activeStopIndex].name}`;
  }
  const preset =
    dataset.presets.find((p) => p.id === state.activePresetId) ??
    dataset.presets[0];
  return `表示中: ${preset?.label ?? ""}`;
}
