import { getJstDateParts, type JstDateParts } from "./jst-date";
import type {
  OyakoSchedule,
  OyakoStructuredSchedule,
} from "./oyako-odekake-schema";

export { getJstDateParts, type JstDateParts } from "./jst-date";

export type OyakoTimePreset = "now" | "today_10" | "today_15" | "saturday_10";

export type OyakoScheduleStatus =
  | "open_tsudoi"
  | "open_normal"
  | "outside_hours"
  | "closed_normal"
  | "outdoor_open"
  | "unknown";

export interface OyakoScheduleEvaluation {
  status: OyakoScheduleStatus;
  label: string;
  detailText: string;
  todayHoursText: string | null;
}

const WEEKDAY_NAMES_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

/**
 * 分数（0〜1440）を H:MM 形式の時刻文字列へ変換する。
 */
export function formatOyakoMinutes(minutes: number): string {
  if (minutes >= 1440) return "24:00";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/**
 * プリセット指定に応じた評価用日時（JST基準）を組み立てる。
 */
export function buildTargetDateForOyakoPreset(
  now: Date,
  preset: OyakoTimePreset,
): Date {
  if (preset === "now") return now;
  const jst = getJstDateParts(now);
  if (preset === "today_10") {
    return new Date(Date.UTC(jst.year, jst.month - 1, jst.day, 10 - 9, 0, 0));
  }
  if (preset === "today_15") {
    return new Date(Date.UTC(jst.year, jst.month - 1, jst.day, 15 - 9, 0, 0));
  }
  // saturday_10: 今日が土曜なら今日、それ以外は次の土曜日の 10:00 JST
  const daysUntilSaturday = (6 - jst.weekday + 7) % 7;
  return new Date(
    Date.UTC(
      jst.year,
      jst.month - 1,
      jst.day + daysUntilSaturday,
      10 - 9,
      0,
      0,
    ),
  );
}

function parseYmdToUtc(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map((v) => Number.parseInt(v, 10));
  return new Date(Date.UTC(y, m - 1, d));
}

function shiftYmd(
  ymd: string,
  deltaDays: number,
): {
  weekday: number;
  ymd: string;
} {
  const dt = parseYmdToUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return {
    weekday: dt.getUTCDay(),
    ymd: `${year}-${month}-${day}`,
  };
}

function isInMmddRange(
  mmdd: string,
  startMmdd: string,
  endMmdd: string,
): boolean {
  if (startMmdd > endMmdd) {
    return mmdd >= startMmdd || mmdd <= endMmdd;
  }
  return mmdd >= startMmdd && mmdd <= endMmdd;
}

function checkMondayHolidayShift(
  schedule: OyakoStructuredSchedule,
  jst: JstDateParts,
  holidays: Record<string, string>,
): { closedReason: string | null; mondayHolidayOpenOverride: boolean } {
  if (schedule.mondayHolidayRule !== "open_and_close_next_weekday") {
    return { closedReason: null, mondayHolidayOpenOverride: false };
  }

  const isTodayHoliday = Boolean(holidays[jst.ymd]);
  if (jst.weekday === 1 && isTodayHoliday) {
    return { closedReason: null, mondayHolidayOpenOverride: true };
  }

  if (jst.weekday >= 2 && jst.weekday <= 5 && !isTodayHoliday) {
    let cursor = shiftYmd(jst.ymd, -1);
    while (holidays[cursor.ymd] && cursor.weekday >= 1) {
      if (cursor.weekday === 1) {
        return {
          closedReason: `月曜祝日（${holidays[cursor.ymd]}）の翌平日振替休館`,
          mondayHolidayOpenOverride: false,
        };
      }
      cursor = shiftYmd(cursor.ymd, -1);
    }
  }

  return { closedReason: null, mondayHolidayOpenOverride: false };
}

function closedNormalResult(reason: string): OyakoScheduleEvaluation {
  return {
    status: "closed_normal",
    label: "通常休館日（参考）",
    detailText: `${reason}（臨時開館・休館は公式案内をご確認ください）`,
    todayHoursText: null,
  };
}

/**
 * 通常スケジュール構造と祝日辞書から、指定日時（JST）における
 * 「通常スケジュール上の参考状態」のみを返す（当日の開館保証は行わない）。
 */
export function evaluateOyakoSchedule(
  schedule: OyakoSchedule,
  targetDate: Date,
  holidays: Record<string, string>,
): OyakoScheduleEvaluation {
  if (schedule.kind === "unknown") {
    return {
      status: "unknown",
      label: "開館時間未確認",
      detailText:
        schedule.note ??
        "開館時間・休館日の詳細が未確認のため公式案内をご確認ください",
      todayHoursText: null,
    };
  }

  if (schedule.kind === "outdoor_open") {
    return {
      status: "outdoor_open",
      label: "終日開放（公園・参考）",
      detailText:
        schedule.subFacilityHoursNote ??
        "公園敷地は終日開放（付帯施設・駐車場の開設時間は公式案内をご確認ください）",
      todayHoursText: "終日開放（付帯施設を除く）",
    };
  }

  const jst = getJstDateParts(targetDate);
  const holidayName = holidays[jst.ymd];
  const isTodayHoliday = Boolean(holidayName);

  if (
    schedule.yearEndClosed &&
    isInMmddRange(
      jst.mmdd,
      schedule.yearEndClosed.startMmdd,
      schedule.yearEndClosed.endMmdd,
    )
  ) {
    return closedNormalResult("年末年始の通常休館期間");
  }

  const mondayShift = checkMondayHolidayShift(schedule, jst, holidays);
  if (mondayShift.closedReason) {
    return closedNormalResult(mondayShift.closedReason);
  }

  if (schedule.closedOnHolidays && isTodayHoliday) {
    return closedNormalResult(`祝日休館（${holidayName}）`);
  }

  if (
    !mondayShift.mondayHolidayOpenOverride &&
    !schedule.openDays.includes(jst.weekday)
  ) {
    return closedNormalResult(
      `通常休館曜日（${WEEKDAY_NAMES_JA[jst.weekday]}曜）`,
    );
  }

  const todayWindow =
    schedule.dayWindows?.[String(jst.weekday)] ?? schedule.defaultWindow;
  const primaryHoursText = `${formatOyakoMinutes(todayWindow.openMinutes)}〜${formatOyakoMinutes(todayWindow.closeMinutes)}`;
  const tsudoiActiveToday =
    schedule.tsudoiWindow !== null &&
    !isTodayHoliday &&
    schedule.tsudoiWindow.openDays.includes(jst.weekday);

  const tsudoiHoursText =
    tsudoiActiveToday && schedule.tsudoiWindow
      ? `${formatOyakoMinutes(schedule.tsudoiWindow.window.openMinutes)}〜${formatOyakoMinutes(schedule.tsudoiWindow.window.closeMinutes)}`
      : null;

  const combinedHoursText = tsudoiHoursText
    ? `つどいの広場 ${tsudoiHoursText} / 通常開館 ${primaryHoursText}`
    : primaryHoursText;

  if (
    tsudoiActiveToday &&
    schedule.tsudoiWindow &&
    jst.minutesOfDay >= schedule.tsudoiWindow.window.openMinutes &&
    jst.minutesOfDay < schedule.tsudoiWindow.window.closeMinutes
  ) {
    return {
      status: "open_tsudoi",
      label: "つどいの広場 通常時間内（参考）",
      detailText: `つどいの広場 ${tsudoiHoursText}（未就園・3歳未満対象）／通常開館 ${primaryHoursText}（学校休業日は8:30〜の場合あり）`,
      todayHoursText: combinedHoursText,
    };
  }

  if (
    jst.minutesOfDay >= todayWindow.openMinutes &&
    jst.minutesOfDay < todayWindow.closeMinutes
  ) {
    return {
      status: "open_normal",
      label: "通常開館時間内（参考）",
      detailText: `本日の通常開館目安 ${primaryHoursText}（行事貸切・臨時休館等は公式案内要確認）`,
      todayHoursText: combinedHoursText,
    };
  }

  const outsideReason =
    jst.minutesOfDay < todayWindow.openMinutes
      ? "通常開館時間前"
      : "通常閉館時間後";

  return {
    status: "outside_hours",
    label: "本日通常開館日（時間外・参考）",
    detailText: `${outsideReason}（通常目安 ${combinedHoursText}・学校休業日は8:30〜の場合あり）`,
    todayHoursText: combinedHoursText,
  };
}

/**
 * 2点間の測地線近似距離（Haversine公式, km）を返す。
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
}
