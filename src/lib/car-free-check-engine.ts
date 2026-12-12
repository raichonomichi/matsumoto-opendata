import type {
  CarFreeDataset,
  CarFreeDistrictRecord,
  CarFreeStopStats,
} from "./car-free-check-schema";

export type WeekdayUsage = "commute" | "daytime" | "low";
export type ReturnTimePref = "late21" | "evening20" | "early1830" | "any";
export type WeekendUsage = "both" | "sat" | "none";
export type TransitMode = "bus_to_station" | "with_rail" | "local";
export type FrequencyPref = "high" | "medium" | "low";

export interface CarFreeAnswers {
  readonly weekdayUsage: WeekdayUsage;
  readonly returnTime: ReturnTimePref;
  readonly weekendUsage: WeekendUsage;
  readonly transitMode: TransitMode;
  readonly frequencyPref: FrequencyPref;
}

export interface CarFreeQuestionOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export interface CarFreeQuestion<
  K extends keyof CarFreeAnswers = keyof CarFreeAnswers,
> {
  readonly id: K;
  readonly step: number;
  readonly shortLabel: string;
  readonly title: string;
  readonly options: readonly CarFreeQuestionOption<CarFreeAnswers[K]>[];
}

export interface CarFreePreset {
  readonly id: string;
  readonly label: string;
  readonly answers: CarFreeAnswers;
}

export type CriterionStatus = "ok" | "partial" | "ng" | "rail";

export interface CriterionCheck {
  readonly id: string;
  readonly label: string;
  readonly status: CriterionStatus;
  readonly detail: string;
}

export type MatchRank = "high" | "good" | "caution" | "hard";

export interface DistrictDiagnosisResult {
  readonly district: CarFreeDistrictRecord;
  readonly matchPercent: number;
  readonly rank: MatchRank;
  readonly rankLabel: string;
  readonly railAssisted: boolean;
  readonly matchedStopCount: number;
  readonly coveragePercent: number;
  readonly topStops: readonly {
    readonly stop: CarFreeStopStats;
    readonly stopMatchPercent: number;
  }[];
  readonly criteria: readonly CriterionCheck[];
  readonly warnings: readonly string[];
}

export interface CarFreeDiagnosisOutput {
  readonly answers: CarFreeAnswers;
  readonly highMatchCount: number;
  readonly goodOrBetterCount: number;
  readonly headline: string;
  readonly topMatches: readonly DistrictDiagnosisResult[];
  readonly allResults: readonly DistrictDiagnosisResult[];
}

export const DEFAULT_CAR_FREE_ANSWERS: CarFreeAnswers = {
  weekdayUsage: "commute",
  returnTime: "evening20",
  weekendUsage: "both",
  transitMode: "bus_to_station",
  frequencyPref: "medium",
};

export const CAR_FREE_QUESTIONS: readonly CarFreeQuestion[] = [
  {
    id: "weekdayUsage",
    step: 1,
    shortLabel: "平日",
    title: "Q1. 平日にバスを使う時間帯は？",
    options: [
      {
        value: "commute",
        label: "朝の通勤・通学（6〜9時）",
      },
      {
        value: "daytime",
        label: "日中の買い物・通院（9〜17時）",
      },
      {
        value: "low",
        label: "平日はあまり乗らない",
      },
    ],
  },
  {
    id: "returnTime",
    step: 2,
    shortLabel: "帰宅",
    title: "Q2. バスで帰宅するのは何時ごろまで？",
    options: [
      {
        value: "late21",
        label: "21時以降も帰りたい",
      },
      {
        value: "evening20",
        label: "20時ごろまで",
      },
      {
        value: "early1830",
        label: "18:30ごろまで",
      },
      {
        value: "any",
        label: "帰宅時刻は気にしない",
      },
    ],
  },
  {
    id: "weekendUsage",
    step: 3,
    shortLabel: "土日",
    title: "Q3. 土日もバスで出かけますか？",
    options: [
      {
        value: "both",
        label: "土日どちらも使う",
      },
      {
        value: "sat",
        label: "土曜だけ使う",
      },
      {
        value: "none",
        label: "平日のみ（土日は使わない）",
      },
    ],
  },
  {
    id: "transitMode",
    step: 4,
    shortLabel: "駅・鉄道",
    title: "Q4. 松本駅や鉄道との使い方は？",
    options: [
      {
        value: "bus_to_station",
        label: "バスで松本駅へ出たい",
      },
      {
        value: "with_rail",
        label: "市内の鉄道駅も併用したい",
      },
      {
        value: "local",
        label: "地区内の移動が中心",
      },
    ],
  },
  {
    id: "frequencyPref",
    step: 5,
    shortLabel: "本数",
    title: "Q5. 1日のバス本数はどのくらい必要？",
    options: [
      {
        value: "high",
        label: "多め（1日30便以上）",
      },
      {
        value: "medium",
        label: "普通（1日8便以上）",
      },
      {
        value: "low",
        label: "少なめでも可（1日3便以上）",
      },
    ],
  },
];

export const CAR_FREE_PRESETS: readonly CarFreePreset[] = [
  {
    id: "commute-late",
    label: "通勤・21時〜・土日も",
    answers: {
      weekdayUsage: "commute",
      returnTime: "late21",
      weekendUsage: "both",
      transitMode: "bus_to_station",
      frequencyPref: "high",
    },
  },
  {
    id: "weekend-only",
    label: "在宅・土日のみ",
    answers: {
      weekdayUsage: "low",
      returnTime: "any",
      weekendUsage: "both",
      transitMode: "bus_to_station",
      frequencyPref: "medium",
    },
  },
  {
    id: "commute-rail",
    label: "通勤・鉄道併用",
    answers: {
      weekdayUsage: "commute",
      returnTime: "evening20",
      weekendUsage: "both",
      transitMode: "with_rail",
      frequencyPref: "medium",
    },
  },
  {
    id: "daytime-errands",
    label: "日中・平日のみ",
    answers: {
      weekdayUsage: "daytime",
      returnTime: "early1830",
      weekendUsage: "none",
      transitMode: "bus_to_station",
      frequencyPref: "medium",
    },
  },
];

/**
 * 0:00 からの経過分数を `HH:MM` 表記へ変換する（未設定時は `-`）。
 */
export function formatMinutesToHHMM(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return "-";
  const hh = Math.floor(minutes / 60);
  const mm = Math.round(minutes % 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function getRankFromPercent(percent: number): {
  rank: MatchRank;
  label: string;
} {
  if (percent >= 80) {
    return { rank: "high", label: "高マッチ" };
  }
  if (percent >= 60) {
    return { rank: "good", label: "検討可" };
  }
  if (percent >= 40) {
    return { rank: "caution", label: "要確認" };
  }
  return { rank: "hard", label: "厳しい" };
}

const TARGET_MORNING_TRIPS: Record<FrequencyPref, number> = {
  high: 8,
  medium: 3,
  low: 1,
};

const TARGET_DAYTIME_TRIPS: Record<FrequencyPref, number> = {
  high: 16,
  medium: 4,
  low: 2,
};

const TARGET_WEEKEND_TRIPS: Record<FrequencyPref, number> = {
  high: 15,
  medium: 4,
  low: 1,
};

const TARGET_DAILY_TRIPS: Record<FrequencyPref, number> = {
  high: 30,
  medium: 8,
  low: 3,
};

const STATION_HUB_STOPS: ReadonlySet<string> = new Set([
  "松本バスターミナル",
  "松本駅お城口",
  "松本駅アルプス口",
  "バスターミナル北",
]);

function usesStationReturnOnly(
  stop: CarFreeStopStats,
  answers: CarFreeAnswers,
): boolean {
  return (
    answers.transitMode !== "local" &&
    stop.hasStationDirect &&
    !STATION_HUB_STOPS.has(stop.name)
  );
}

function pickLastBusMinute(
  returnArrivalMin: number | null,
  departureMin: number | null,
  stationReturnOnly: boolean,
): number | null {
  if (stationReturnOnly) {
    return returnArrivalMin;
  }
  const best = Math.max(returnArrivalMin ?? -1, departureMin ?? -1);
  return best >= 0 ? best : null;
}

function getEffectiveLastMinuteForStop(
  stop: CarFreeStopStats,
  answers: CarFreeAnswers,
): number | null {
  const stationReturnOnly = usesStationReturnOnly(stop, answers);
  const weekendOnly =
    answers.weekdayUsage === "low" && answers.weekendUsage !== "none";
  if (weekendOnly) {
    if (answers.weekendUsage === "both") {
      const satMax = pickLastBusMinute(
        stop.saturdayLastReturnArrivalMin,
        stop.saturdayLastDepartureMin,
        stationReturnOnly,
      );
      const sunMax = pickLastBusMinute(
        stop.sundayLastReturnArrivalMin,
        stop.sundayLastDepartureMin,
        stationReturnOnly,
      );
      if (satMax === null || sunMax === null) {
        return null;
      }
      return Math.min(satMax, sunMax);
    }
    return pickLastBusMinute(
      stop.saturdayLastReturnArrivalMin,
      stop.saturdayLastDepartureMin,
      stationReturnOnly,
    );
  }

  return pickLastBusMinute(
    stop.weekdayLastReturnArrivalMin,
    stop.weekdayLastDepartureMin,
    stationReturnOnly,
  );
}

function scoreLastBusMinute(
  lastMin: number | null,
  pref: ReturnTimePref,
): number {
  if (pref === "any") return 1;
  if (lastMin === null) return 0;
  if (pref === "late21") {
    if (lastMin >= 1260) return 1.0;
    if (lastMin >= 1200) return 0.5;
    if (lastMin >= 1140) return 0.2;
    return 0;
  }
  if (pref === "evening20") {
    if (lastMin >= 1200) return 1.0;
    if (lastMin >= 1140) return 0.5;
    if (lastMin >= 1080) return 0.2;
    return 0;
  }
  // early1830 (18:30 = 1110)
  if (lastMin >= 1110) return 1.0;
  if (lastMin >= 1050) return 0.5;
  return 0.2;
}

function evaluateStopScore(
  stop: CarFreeStopStats,
  answers: CarFreeAnswers,
  districtHasRail: boolean,
): number {
  let weightedSum = 0;
  let totalWeight = 0;

  // 1. 平日利用
  if (answers.weekdayUsage === "commute") {
    const target = TARGET_MORNING_TRIPS[answers.frequencyPref];
    const ratio = Math.min(1, stop.weekdayMorningOneWayTrips / target);
    const score = stop.runsEveryWeekday ? ratio : Math.min(0.35, ratio * 0.4);
    weightedSum += score * 30;
    totalWeight += 30;
  } else if (answers.weekdayUsage === "daytime") {
    const target = TARGET_DAYTIME_TRIPS[answers.frequencyPref];
    const ratio = Math.min(1, stop.weekdayDaytimeOneWayTrips / target);
    const weekdayFactor = stop.runsEveryWeekday
      ? 1.0
      : stop.isWeekdayLimited
        ? 0.5
        : 0.2;
    weightedSum += ratio * weekdayFactor * 25;
    totalWeight += 25;
  }

  // 2. 夜の最終便
  if (answers.returnTime !== "any") {
    const weight = answers.returnTime === "early1830" ? 20 : 25;
    const lastMin = getEffectiveLastMinuteForStop(stop, answers);
    weightedSum += scoreLastBusMinute(lastMin, answers.returnTime) * weight;
    totalWeight += weight;
  }

  // 3. 土日祝
  if (answers.weekendUsage === "both") {
    const target = TARGET_WEEKEND_TRIPS[answers.frequencyPref];
    let score = 0;
    if (stop.saturdayOneWayTrips > 0 && stop.sundayOneWayTrips > 0) {
      const minWeekend = Math.min(
        stop.saturdayOneWayTrips,
        stop.sundayOneWayTrips,
      );
      score = Math.min(1, minWeekend / target);
    } else if (stop.saturdayOneWayTrips > 0) {
      score = 0.25;
    }
    weightedSum += score * 25;
    totalWeight += 25;
  } else if (answers.weekendUsage === "sat") {
    const target = TARGET_WEEKEND_TRIPS[answers.frequencyPref];
    const score =
      stop.saturdayOneWayTrips > 0
        ? Math.min(1, stop.saturdayOneWayTrips / target)
        : 0;
    weightedSum += score * 20;
    totalWeight += 20;
  }

  // 4. 拠点・電車併用
  {
    let score = 1.0;
    if (answers.transitMode === "bus_to_station") {
      score = stop.hasStationDirect ? 1.0 : 0.25;
    } else if (answers.transitMode === "with_rail") {
      score = stop.hasStationDirect || districtHasRail ? 1.0 : 0.4;
    }
    weightedSum += score * 15;
    totalWeight += 15;
  }

  // 5. 1日あたり片道相当便数
  {
    const target = TARGET_DAILY_TRIPS[answers.frequencyPref];
    let refTrips = stop.weekdayOneWayTrips;
    if (answers.weekdayUsage === "low" && answers.weekendUsage === "both") {
      refTrips = Math.min(stop.saturdayOneWayTrips, stop.sundayOneWayTrips);
    } else if (
      answers.weekdayUsage === "low" &&
      answers.weekendUsage === "sat"
    ) {
      refTrips = stop.saturdayOneWayTrips;
    }
    const score = Math.min(1, refTrips / target);
    weightedSum += score * 15;
    totalWeight += 15;
  }

  if (totalWeight <= 0) return 100;
  return Math.round((weightedSum / totalWeight) * 100);
}

function computeRailBaseScore(
  district: CarFreeDistrictRecord,
  answers: CarFreeAnswers,
): number {
  if (district.stations.length === 0) return 0;
  const hasJrShinonoi = district.stations.some((s) =>
    s.lines.some((l) => l.includes("篠ノ井線")),
  );
  let base = hasJrShinonoi || district.stations.length >= 2 ? 84 : 76;
  if (answers.frequencyPref === "high") base -= 4;
  if (answers.returnTime === "late21") base -= 2;
  return base;
}

export function formatLastBusLabel(stop: CarFreeStopStats): string {
  if (
    stop.weekdayLastReturnArrivalMin !== null &&
    stop.weekdayLastReturnStationDepMin !== null
  ) {
    return `松本駅発 ${formatMinutesToHHMM(stop.weekdayLastReturnStationDepMin)}→着 ${formatMinutesToHHMM(stop.weekdayLastReturnArrivalMin)}`;
  }
  if (stop.weekdayLastDepartureMin !== null) {
    return `最終発 ${formatMinutesToHHMM(stop.weekdayLastDepartureMin)}`;
  }
  return "平日便なし";
}

function formatReturnCriteriaLabel(
  stop: CarFreeStopStats,
  answers: CarFreeAnswers,
): string {
  const stationReturnOnly = usesStationReturnOnly(stop, answers);
  if (answers.weekdayUsage === "low" && answers.weekendUsage !== "none") {
    const satMax = pickLastBusMinute(
      stop.saturdayLastReturnArrivalMin,
      stop.saturdayLastDepartureMin,
      stationReturnOnly,
    );
    const sunMax = pickLastBusMinute(
      stop.sundayLastReturnArrivalMin,
      stop.sundayLastDepartureMin,
      stationReturnOnly,
    );
    const prefix = stationReturnOnly ? "駅帰り" : "最終";
    if (answers.weekendUsage === "both") {
      const satText =
        satMax !== null
          ? `土(${prefix})${formatMinutesToHHMM(satMax)}`
          : stationReturnOnly
            ? "土曜駅帰りなし"
            : "土曜運休";
      const sunText =
        sunMax !== null
          ? `日(${prefix})${formatMinutesToHHMM(sunMax)}`
          : stationReturnOnly
            ? "日曜駅帰りなし"
            : "日曜運休";
      return `${satText} / ${sunText}`;
    }
    return satMax !== null
      ? `土曜${prefix}${formatMinutesToHHMM(satMax)}`
      : stationReturnOnly
        ? "土曜駅帰りなし"
        : "土曜運休";
  }
  if (stationReturnOnly) {
    if (
      stop.weekdayLastReturnArrivalMin !== null &&
      stop.weekdayLastReturnStationDepMin !== null
    ) {
      return `松本駅発 ${formatMinutesToHHMM(stop.weekdayLastReturnStationDepMin)}→着 ${formatMinutesToHHMM(stop.weekdayLastReturnArrivalMin)}`;
    }
    return stop.weekdayLastDepartureMin !== null
      ? `駅帰りなし（最終発 ${formatMinutesToHHMM(stop.weekdayLastDepartureMin)}）`
      : "平日便なし";
  }
  return formatLastBusLabel(stop);
}

function buildCriteriaChecks(
  district: CarFreeDistrictRecord,
  bestStop: CarFreeStopStats | null,
  answers: CarFreeAnswers,
  railAssisted: boolean,
): CriterionCheck[] {
  const checks: CriterionCheck[] = [];

  if (answers.weekdayUsage === "commute") {
    if (!bestStop) {
      checks.push({
        id: "weekday",
        label: "平日朝",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? `${district.stations.map((s) => `${s.name}駅`).join("・")}利用`
          : "バス停なし",
      });
    } else {
      const target = TARGET_MORNING_TRIPS[answers.frequencyPref];
      const status: CriterionStatus = !bestStop.runsEveryWeekday
        ? "ng"
        : bestStop.weekdayMorningOneWayTrips >= target
          ? "ok"
          : bestStop.weekdayMorningOneWayTrips >= 1
            ? "partial"
            : "ng";
      checks.push({
        id: "weekday",
        label: "平日朝",
        status,
        detail: bestStop.runsEveryWeekday
          ? `${bestStop.name} 朝${bestStop.weekdayMorningOneWayTrips}便`
          : `${bestStop.name} 朝${bestStop.weekdayMorningOneWayTrips}便(一部運休)`,
      });
    }
  } else if (answers.weekdayUsage === "daytime") {
    if (!bestStop) {
      checks.push({
        id: "weekday",
        label: "平日昼",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? `${district.stations.map((s) => `${s.name}駅`).join("・")}利用`
          : "バス停なし",
      });
    } else {
      const target = TARGET_DAYTIME_TRIPS[answers.frequencyPref];
      const status: CriterionStatus = !bestStop.runsEveryWeekday
        ? bestStop.isWeekdayLimited
          ? "partial"
          : "ng"
        : bestStop.weekdayDaytimeOneWayTrips >= target
          ? "ok"
          : bestStop.weekdayDaytimeOneWayTrips >= 2
            ? "partial"
            : "ng";
      checks.push({
        id: "weekday",
        label: "平日昼",
        status,
        detail: `${bestStop.name} 昼${bestStop.weekdayDaytimeOneWayTrips}便`,
      });
    }
  }

  if (answers.returnTime !== "any") {
    if (!bestStop) {
      checks.push({
        id: "return",
        label: "最終便",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted ? "公式時刻表で確認" : "バス停なし",
      });
    } else {
      const effectiveMin = getEffectiveLastMinuteForStop(bestStop, answers);
      const score = scoreLastBusMinute(effectiveMin, answers.returnTime);
      const status: CriterionStatus =
        score >= 1
          ? "ok"
          : score > 0
            ? "partial"
            : railAssisted
              ? "rail"
              : "ng";
      checks.push({
        id: "return",
        label: "最終便",
        status,
        detail: `${bestStop.name} ${formatReturnCriteriaLabel(bestStop, answers)}`,
      });
    }
  }

  if (answers.weekendUsage !== "none") {
    if (!bestStop) {
      checks.push({
        id: "weekend",
        label: answers.weekendUsage === "both" ? "土日" : "土曜",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted ? "公式時刻表で確認" : "バス停なし",
      });
    } else if (answers.weekendUsage === "both") {
      const target = TARGET_WEEKEND_TRIPS[answers.frequencyPref];
      const minWk = Math.min(
        bestStop.saturdayOneWayTrips,
        bestStop.sundayOneWayTrips,
      );
      const status: CriterionStatus =
        bestStop.sundayOneWayTrips === 0
          ? railAssisted
            ? "rail"
            : "ng"
          : minWk >= target
            ? "ok"
            : "partial";
      checks.push({
        id: "weekend",
        label: "土日",
        status,
        detail:
          bestStop.sundayOneWayTrips === 0
            ? `${bestStop.name} 土${bestStop.saturdayOneWayTrips}/日運休`
            : `${bestStop.name} 土${bestStop.saturdayOneWayTrips}/日${bestStop.sundayOneWayTrips}便`,
      });
    } else {
      const target = TARGET_WEEKEND_TRIPS[answers.frequencyPref];
      const status: CriterionStatus =
        bestStop.saturdayOneWayTrips === 0
          ? railAssisted
            ? "rail"
            : "ng"
          : bestStop.saturdayOneWayTrips >= target
            ? "ok"
            : "partial";
      checks.push({
        id: "weekend",
        label: "土曜",
        status,
        detail: `${bestStop.name} 土${bestStop.saturdayOneWayTrips}便`,
      });
    }
  }

  // 拠点・鉄道補完
  if (answers.transitMode === "bus_to_station") {
    const status: CriterionStatus = bestStop?.hasStationDirect ? "ok" : "ng";
    checks.push({
      id: "transit",
      label: "駅直通",
      status,
      detail: bestStop?.hasStationDirect
        ? `あり(${bestStop.name}他)`
        : "直通バスなし",
    });
  } else if (answers.transitMode === "with_rail") {
    const hasStation = district.stations.length > 0;
    const status: CriterionStatus = hasStation
      ? "ok"
      : bestStop?.hasStationDirect
        ? "ok"
        : "partial";
    checks.push({
      id: "transit",
      label: "駅アクセス",
      status,
      detail: hasStation
        ? district.stations.map((s) => `${s.name}駅`).join("・")
        : bestStop?.hasStationDirect
          ? "駅なし(直通バス有)"
          : "駅・直通バスなし",
    });
  }

  return checks;
}

function buildWarnings(
  district: CarFreeDistrictRecord,
  answers: CarFreeAnswers,
  matchedStopCount: number,
  railAssisted: boolean,
): string[] {
  const warnings: string[] = [];

  if (district.stopCount > 0) {
    const noSundayCount = district.stopCount - district.sundayStopCount;
    if (
      answers.weekendUsage === "both" &&
      noSundayCount > 0 &&
      noSundayCount / district.stopCount >= 0.3
    ) {
      warnings.push(
        `${district.stopCount}箇所中${noSundayCount}箇所は日曜運休`,
      );
    }

    if (district.weekdayLimitedStopCount > 0) {
      warnings.push(
        `一部(${district.weekdayLimitedStopCount}箇所)は特定曜日のみ`,
      );
    }

    if (matchedStopCount > 0 && matchedStopCount < district.stopCount) {
      const ratio = matchedStopCount / district.stopCount;
      if (ratio < 0.5) {
        warnings.push(
          `対象は${matchedStopCount}/${district.stopCount}停留所のみ`,
        );
      }
    }
  } else if (!railAssisted) {
    warnings.push("地区内バス停なし(駅・隣接地区利用)");
  }

  if (railAssisted) {
    warnings.push("鉄道の時刻は公式時刻表で確認");
  }

  return warnings;
}

/**
 * 5問の回答に基づき全35地区の適合度（マッチ率）を算出する。
 */
export function evaluateCarFreeDiagnosis(
  dataset: CarFreeDataset,
  answers: CarFreeAnswers,
): CarFreeDiagnosisOutput {
  const results: DistrictDiagnosisResult[] = dataset.districts.map(
    (district) => {
      const hasRail = district.stations.length > 0;
      const scoredStops = district.stops
        .map((stop) => ({
          stop,
          stopMatchPercent: evaluateStopScore(stop, answers, hasRail),
        }))
        .sort(
          (a, b) =>
            b.stopMatchPercent - a.stopMatchPercent ||
            b.stop.weekdayOneWayTrips - a.stop.weekdayOneWayTrips ||
            b.stop.sundayOneWayTrips - a.stop.sundayOneWayTrips,
        );

      const matchedStopCount = scoredStops.filter(
        (s) => s.stopMatchPercent >= 70,
      ).length;
      const coveragePercent =
        district.stopCount > 0
          ? Math.round((matchedStopCount / district.stopCount) * 100)
          : 0;

      let busScore = 0;
      if (scoredStops.length > 0) {
        const topSlice = scoredStops.slice(0, Math.min(3, scoredStops.length));
        const topAvg =
          topSlice.reduce((sum, s) => sum + s.stopMatchPercent, 0) /
          topSlice.length;
        busScore = Math.round(topAvg * 0.8 + coveragePercent * 0.2);
      }

      let matchPercent = busScore;
      let railAssisted = false;

      if (answers.transitMode === "with_rail" && hasRail) {
        const railBase = computeRailBaseScore(district, answers);
        if (railBase > busScore) {
          matchPercent = Math.round(railBase * 0.8 + busScore * 0.2);
          railAssisted = true;
        }
      }

      matchPercent = Math.max(0, Math.min(100, matchPercent));
      const { rank, label: rankLabel } = getRankFromPercent(matchPercent);
      const bestStop = scoredStops[0]?.stop ?? null;
      const criteria = buildCriteriaChecks(
        district,
        bestStop,
        answers,
        railAssisted,
      );
      const warnings = buildWarnings(
        district,
        answers,
        matchedStopCount,
        railAssisted,
      );

      return {
        district,
        matchPercent,
        rank,
        rankLabel,
        railAssisted,
        matchedStopCount,
        coveragePercent,
        topStops: scoredStops.slice(0, 3),
        criteria,
        warnings,
      };
    },
  );

  results.sort(
    (a, b) =>
      b.matchPercent - a.matchPercent ||
      b.matchedStopCount - a.matchedStopCount ||
      (b.topStops[0]?.stop.weekdayOneWayTrips ?? 0) -
        (a.topStops[0]?.stop.weekdayOneWayTrips ?? 0) ||
      a.district.code - b.district.code,
  );

  const highMatchCount = results.filter((r) => r.matchPercent >= 80).length;
  const goodOrBetterCount = results.filter((r) => r.matchPercent >= 60).length;
  const top1 = results[0];

  let headline = "";
  if (highMatchCount > 0 && top1) {
    headline = `「${top1.district.displayName}」など ${highMatchCount}地区が高マッチ（80%+）`;
  } else if (goodOrBetterCount > 0 && top1) {
    headline = `「${top1.district.displayName}」など ${goodOrBetterCount}地区が検討可（60%+）`;
  } else {
    headline = "バス単体では候補少なめ（鉄道併用も検討）";
  }

  return {
    answers,
    highMatchCount,
    goodOrBetterCount,
    headline,
    topMatches: results.slice(0, 5),
    allResults: results,
  };
}

const VALID_WEEKDAY: ReadonlySet<string> = new Set<WeekdayUsage>([
  "commute",
  "daytime",
  "low",
]);
const VALID_RETURN: ReadonlySet<string> = new Set<ReturnTimePref>([
  "late21",
  "evening20",
  "early1830",
  "any",
]);
const VALID_WEEKEND: ReadonlySet<string> = new Set<WeekendUsage>([
  "both",
  "sat",
  "none",
]);
const VALID_TRANSIT: ReadonlySet<string> = new Set<TransitMode>([
  "bus_to_station",
  "with_rail",
  "local",
]);
const VALID_FREQ: ReadonlySet<string> = new Set<FrequencyPref>([
  "high",
  "medium",
  "low",
]);

/**
 * URL クエリ文字列から診断回答を復元する（未指定・不正値は既定値へフォールバック）。
 */
export function parseCarFreeQuery(search: string): {
  answers: CarFreeAnswers;
  hasExplicitQuery: boolean;
} {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const w = params.get("w");
  const r = params.get("r");
  const e = params.get("e");
  const t = params.get("t");
  const f = params.get("f");

  const hasExplicitQuery = Boolean(
    (w && VALID_WEEKDAY.has(w)) ||
      (r && VALID_RETURN.has(r)) ||
      (e && VALID_WEEKEND.has(e)) ||
      (t && VALID_TRANSIT.has(t)) ||
      (f && VALID_FREQ.has(f)),
  );

  return {
    hasExplicitQuery,
    answers: {
      weekdayUsage:
        w && VALID_WEEKDAY.has(w)
          ? (w as WeekdayUsage)
          : DEFAULT_CAR_FREE_ANSWERS.weekdayUsage,
      returnTime:
        r && VALID_RETURN.has(r)
          ? (r as ReturnTimePref)
          : DEFAULT_CAR_FREE_ANSWERS.returnTime,
      weekendUsage:
        e && VALID_WEEKEND.has(e)
          ? (e as WeekendUsage)
          : DEFAULT_CAR_FREE_ANSWERS.weekendUsage,
      transitMode:
        t && VALID_TRANSIT.has(t)
          ? (t as TransitMode)
          : DEFAULT_CAR_FREE_ANSWERS.transitMode,
      frequencyPref:
        f && VALID_FREQ.has(f)
          ? (f as FrequencyPref)
          : DEFAULT_CAR_FREE_ANSWERS.frequencyPref,
    },
  };
}

/**
 * 診断回答を URL クエリ文字列へシリアライズする。
 */
export function buildCarFreeQuery(answers: CarFreeAnswers): string {
  const params = new URLSearchParams();
  params.set("w", answers.weekdayUsage);
  params.set("r", answers.returnTime);
  params.set("e", answers.weekendUsage);
  params.set("t", answers.transitMode);
  params.set("f", answers.frequencyPref);
  return `?${params.toString()}`;
}
