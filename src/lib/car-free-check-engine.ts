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
  readonly description: string;
}

export interface CarFreeQuestion<
  K extends keyof CarFreeAnswers = keyof CarFreeAnswers,
> {
  readonly id: K;
  readonly step: number;
  readonly title: string;
  readonly helper: string;
  readonly options: readonly CarFreeQuestionOption<CarFreeAnswers[K]>[];
}

export interface CarFreePreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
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
  readonly summaryText: string;
}

export interface CarFreeDiagnosisOutput {
  readonly answers: CarFreeAnswers;
  readonly highMatchCount: number;
  readonly goodOrBetterCount: number;
  readonly headline: string;
  readonly overviewText: string;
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
    title: "Q1. 平日のバス・移動の使い方は？",
    helper:
      "平日（月〜金）に毎日乗る必要があるか、どの時間帯に乗るかを選びます。",
    options: [
      {
        value: "commute",
        label: "朝の通勤・通学で毎日使う（6〜9時台）",
        description: "月〜金すべて運行している路線と朝の便数を重視します",
      },
      {
        value: "daytime",
        label: "日中の通院・買い物などで使う（9〜17時台）",
        description: "昼間の便数や平日ダイヤの安定度を重視します",
      },
      {
        value: "low",
        label: "平日はあまり乗らない（在宅・週末中心）",
        description: "平日の朝・昼の条件は重視せず、他の条件で判定します",
      },
    ],
  },
  {
    id: "returnTime",
    step: 2,
    title: "Q2. 夜の帰宅（最終バス）はいつ頃まで必要？",
    helper: "松本駅周辺から帰宅する最終バス・運行時刻の目安を選びます。",
    options: [
      {
        value: "late21",
        label: "21時以降もバスで帰りたい",
        description: "残業や食事のあとも終バスに間に合うエリアを優先します",
      },
      {
        value: "evening20",
        label: "20時ごろまでに帰れれば十分",
        description: "夕方〜夜20時前後の最終便まであるエリアを重視します",
      },
      {
        value: "early1830",
        label: "18:30ごろまでに帰れればよい",
        description: "定時上がりや夕方の帰宅に間に合う便を基準にします",
      },
      {
        value: "any",
        label: "夜の終バス時刻は気にしない",
        description: "昼間の利用が中心のため最終時刻を条件から外します",
      },
    ],
  },
  {
    id: "weekendUsage",
    step: 3,
    title: "Q3. 土日祝もバスでお出かけしたいですか？",
    helper:
      "松本市のバスは日曜運休・土曜のみ運行の停留所が多いため重要な判定軸です。",
    options: [
      {
        value: "both",
        label: "土曜も日曜もどちらも使いたい",
        description: "日曜・祝日も運行している路線があるかを厳しく見ます",
      },
      {
        value: "sat",
        label: "土曜だけ使えればよい（日曜は乗らない）",
        description: "土曜日ダイヤの運行有無と本数を判定します",
      },
      {
        value: "none",
        label: "平日に乗れればOK（土日は使わない）",
        description: "土休日の運休は減点せず、平日の条件だけで判定します",
      },
    ],
  },
  {
    id: "transitMode",
    step: 4,
    title: "Q4. 移動の拠点と鉄道（JR・上高地線）の併用は？",
    helper:
      "松本駅方面へバスだけで出るか、電車駅も併用するかを教えてください。",
    options: [
      {
        value: "bus_to_station",
        label: "バスだけで松本駅・中心部へ出たい",
        description: "松本駅・バスターミナルへ直通するバス路線を重視します",
      },
      {
        value: "with_rail",
        label: "JRや上高地線の電車も併用してよい",
        description: "地区内に鉄道駅がある場合も補完して評価します",
      },
      {
        value: "local",
        label: "地区内・近隣の商業施設や支所に行ければよい",
        description: "松本駅直通でなくても地域内のバス便があれば評価します",
      },
    ],
  },
  {
    id: "frequencyPref",
    step: 5,
    title: "Q5. バスの本数・待ち時間の許容度合いは？",
    helper: "1日あたりの片道相当便数の目安として計算に反映します。",
    options: [
      {
        value: "high",
        label: "なるべく本数が多い場所がいい（1日30便以上目安）",
        description:
          "1時間に2本以上など時間をあまり気にせず乗れる幹線エリアを重視します",
      },
      {
        value: "medium",
        label: "時刻表に合わせて乗る（1日8便以上目安）",
        description: "1〜2時間に1本程度の標準的な本数があれば十分とします",
      },
      {
        value: "low",
        label: "時間が合えば1日数本でもよい（1日3便以上目安）",
        description: "本数が少なくても運行さえしていれば候補に含めます",
      },
    ],
  },
];

export const CAR_FREE_PRESETS: readonly CarFreePreset[] = [
  {
    id: "commute-late",
    label: "平日通勤・21時帰宅・土日も利用",
    description: "車なしでフルに働く・休日に外出する標準ケース",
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
    label: "平日は在宅・土日だけバス外出",
    description: "テレワークや週末中心の暮らし向け",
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
    label: "平日通勤・電車（JR/上高地線）併用",
    description: "郊外の駅沿線も候補に入れたい場合",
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
    label: "平日日中の通院・買い物中心",
    description: "朝夕のラッシュや日曜外出は重視しない場合",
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
    return { rank: "good", label: "条件付きで検討可" };
  }
  if (percent >= 40) {
    return { rank: "caution", label: "停留所選び・工夫が必要" };
  }
  return { rank: "hard", label: "バス中心は厳しい" };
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
    return `松本駅発 ${formatMinutesToHHMM(stop.weekdayLastReturnStationDepMin)} → 着 ${formatMinutesToHHMM(stop.weekdayLastReturnArrivalMin)}`;
  }
  if (stop.weekdayLastDepartureMin !== null) {
    return `停留所最終発 ${formatMinutesToHHMM(stop.weekdayLastDepartureMin)}`;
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
          ? `土(${prefix}) ${formatMinutesToHHMM(satMax)}`
          : stationReturnOnly
            ? "土曜駅帰りなし"
            : "土曜運休";
      const sunText =
        sunMax !== null
          ? `日(${prefix}) ${formatMinutesToHHMM(sunMax)}`
          : stationReturnOnly
            ? "日曜駅帰りなし"
            : "日曜運休";
      return `${satText} / ${sunText}`;
    }
    return satMax !== null
      ? `土曜${prefix} ${formatMinutesToHHMM(satMax)}`
      : stationReturnOnly
        ? "土曜駅帰りなし"
        : "土曜運休";
  }
  if (stationReturnOnly) {
    if (
      stop.weekdayLastReturnArrivalMin !== null &&
      stop.weekdayLastReturnStationDepMin !== null
    ) {
      return `松本駅発 ${formatMinutesToHHMM(stop.weekdayLastReturnStationDepMin)} → 着 ${formatMinutesToHHMM(stop.weekdayLastReturnArrivalMin)}`;
    }
    return stop.weekdayLastDepartureMin !== null
      ? `松本駅発の帰り便なし（停留所発 ${formatMinutesToHHMM(stop.weekdayLastDepartureMin)}）`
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
        label: "平日朝（6〜9時）",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? `バス停なし（${district.stations.map((s) => `${s.name}駅`).join("・")}を利用想定）`
          : "地区内に対象バス停がありません",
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
        label: "平日朝（6〜9時）",
        status,
        detail: bestStop.runsEveryWeekday
          ? `${bestStop.name}: 朝 片道相当 ${bestStop.weekdayMorningOneWayTrips}便（月〜金毎日運行）`
          : `${bestStop.name}: 平日一部曜日運休あり（朝 ${bestStop.weekdayMorningOneWayTrips}便）`,
      });
    }
  } else if (answers.weekdayUsage === "daytime") {
    if (!bestStop) {
      checks.push({
        id: "weekday",
        label: "平日日中（9〜17時）",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? `バス停なし（${district.stations.map((s) => `${s.name}駅`).join("・")}を利用想定）`
          : "地区内に対象バス停がありません",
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
        label: "平日日中（9〜17時）",
        status,
        detail: `${bestStop.name}: 昼 片道相当 ${bestStop.weekdayDaytimeOneWayTrips}便`,
      });
    }
  }

  if (answers.returnTime !== "any") {
    if (!bestStop) {
      checks.push({
        id: "return",
        label: "夜の最終便",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? "鉄道の終電時刻は公式時刻表で確認"
          : "対象バス路線なし",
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
        label: "夜の最終便",
        status,
        detail: `${bestStop.name}: ${formatReturnCriteriaLabel(bestStop, answers)}`,
      });
    }
  }

  if (answers.weekendUsage !== "none") {
    if (!bestStop) {
      checks.push({
        id: "weekend",
        label:
          answers.weekendUsage === "both" ? "土日祝の運行" : "土曜日の運行",
        status: railAssisted ? "rail" : "ng",
        detail: railAssisted
          ? "鉄道の土休日ダイヤは公式時刻表で確認"
          : "対象バス路線なし",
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
        label: "土日祝の運行",
        status,
        detail:
          bestStop.sundayOneWayTrips === 0
            ? `${bestStop.name}: 土 ${bestStop.saturdayOneWayTrips}便 / 日曜運休（0便）`
            : `${bestStop.name}: 土 ${bestStop.saturdayOneWayTrips}便 / 日 ${bestStop.sundayOneWayTrips}便`,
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
        label: "土曜日の運行",
        status,
        detail: `${bestStop.name}: 土曜 ${bestStop.saturdayOneWayTrips}便`,
      });
    }
  }

  // 拠点・鉄道補完
  if (answers.transitMode === "bus_to_station") {
    const status: CriterionStatus = bestStop?.hasStationDirect ? "ok" : "ng";
    checks.push({
      id: "transit",
      label: "松本駅直通バス",
      status,
      detail: bestStop?.hasStationDirect
        ? `松本駅・BT直通あり（${bestStop.name} など）`
        : "地区内に松本駅・BT直通のバス路線がありません",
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
      label: "鉄道・駅アクセス",
      status,
      detail: hasStation
        ? `${district.stations.map((s) => `${s.name}駅`).join("・")}（${district.stations[0]?.lines.join("・")}）`
        : bestStop?.hasStationDirect
          ? "鉄道駅なし（松本駅直通バスで補完）"
          : "鉄道駅・松本駅直通バスともになし",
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
        `地区内 ${district.stopCount}停留所のうち ${noSundayCount}箇所は日曜運休です。日曜も動く停留所周辺を選ぶのがポイントです。`,
      );
    }

    if (district.weekdayLimitedStopCount > 0) {
      warnings.push(
        `地区内の一部（${district.weekdayLimitedStopCount}停留所）は平日でも特定曜日のみの運行です。`,
      );
    }

    if (matchedStopCount > 0 && matchedStopCount < district.stopCount) {
      const ratio = matchedStopCount / district.stopCount;
      if (ratio < 0.5) {
        warnings.push(
          `条件を十分に満たすのは幹線沿いなど一部（${matchedStopCount}/${district.stopCount}停留所）に限られます。`,
        );
      }
    }
  } else if (!railAssisted) {
    warnings.push(
      "地区内にぐるっとまつもとバスの停留所がありません（隣接地区の停留所や鉄道利用が必要です）。",
    );
  }

  if (railAssisted) {
    warnings.push(
      "鉄道（JR・アルピコ交通上高地線）の運行本数・終電時刻は GTFS-JP 未収録のため、各社公式時刻表であわせてご確認ください。",
    );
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

      let summaryText = "";
      if (railAssisted) {
        summaryText = `${district.stations.map((s) => `${s.name}駅`).join("・")}の利用を前提にすると候補に入りやすい地区です。`;
      } else if (bestStop && matchPercent >= 80) {
        summaryText = `${bestStop.name}周辺など、平日・休日のバス便と帰宅時刻が条件に合いやすい地区です。`;
      } else if (bestStop && matchPercent >= 60) {
        summaryText = `${bestStop.name}など一部エリアは条件に合いますが、停留所や時間帯の確認がおすすめです。`;
      } else if (bestStop) {
        summaryText = `バスの本数・最終時刻・日曜運行のいずれかが条件より少なく、車なしでは工夫が要ります。`;
      } else {
        summaryText = `地区内にぐるっとまつもとバスの停留所がないため、他交通機関の併用が必要です。`;
      }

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
        summaryText,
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
  let overviewText = "";
  if (highMatchCount > 0 && top1) {
    headline = `あなたの条件では「${top1.district.displayName}」など ${highMatchCount}地区が高マッチ（80%以上）です`;
    overviewText = `全35地区のうち、バス便数・最終便・運行曜日の条件を高い水準で満たすのは ${highMatchCount}地区（条件付きで検討できる地区を含めると ${goodOrBetterCount}地区）です。`;
  } else if (goodOrBetterCount > 0 && top1) {
    headline = `全条件を完全に満たす地区は限られますが、「${top1.district.displayName}」など ${goodOrBetterCount}地区が検討候補です`;
    overviewText = `21時以降の最終便や日曜運行などの条件に対して、一部制限があるものの幹線停留所周辺や鉄道併用で検討できる地区が ${goodOrBetterCount}地区あります。`;
  } else {
    headline =
      "バスだけで条件を満たす地区は少なめです（鉄道併用や条件調整もご検討ください）";
    overviewText =
      "希望される時間帯・本数・日曜運行をすべてバス単体で満たす地区が限られます。Q4を「鉄道併用」にするか、停留所ごとの時刻表を確認すると候補が広がります。";
  }

  return {
    answers,
    highMatchCount,
    goodOrBetterCount,
    headline,
    overviewText,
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
