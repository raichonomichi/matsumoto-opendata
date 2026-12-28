export interface JstDateParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  minutesOfDay: number;
  ymd: string;
  mmdd: string;
  nthOfWeekday: number;
}

export interface JstDateTimeParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
  ymd: string;
  secondsOfDay: number;
}

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  ymd: string;
  mmdd: string;
  nthOfWeekday: number;
}

function formatUtcDateParts(dt: Date): CalendarDateParts {
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth() + 1;
  const day = dt.getUTCDate();
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return {
    year,
    month,
    day,
    weekday: dt.getUTCDay(),
    ymd: `${year}-${mm}-${dd}`,
    mmdd: `${mm}-${dd}`,
    nthOfWeekday: Math.floor((day - 1) / 7) + 1,
  };
}

/**
 * YYYY-MM-DD 文字列を暦日として日数だけ前後移動し、移動先の日付パーツを返す。
 */
export function shiftYmd(ymd: string, deltaDays: number): CalendarDateParts {
  const [year, month, day] = ymd.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcDateParts(dt);
}

/**
 * MM-DD 文字列が開始〜終了の期間内かを判定する（年またぎの期間に対応）。
 */
export function isInMmddRange(
  mmdd: string,
  startMmdd: string,
  endMmdd: string,
): boolean {
  if (startMmdd > endMmdd) {
    return mmdd >= startMmdd || mmdd <= endMmdd;
  }
  return mmdd >= startMmdd && mmdd <= endMmdd;
}

interface JstNumericParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
  ymd: string;
  mmdd: string;
  minutesOfDay: number;
  secondsOfDay: number;
  nthOfWeekday: number;
}

const jstFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function getJstNumericParts(date: Date): JstNumericParts {
  const parts = jstFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  const year = Number.parseInt(map.year ?? "1970", 10);
  const month = Number.parseInt(map.month ?? "1", 10);
  const day = Number.parseInt(map.day ?? "1", 10);
  const hour = Number.parseInt(map.hour ?? "0", 10) % 24;
  const minute = Number.parseInt(map.minute ?? "0", 10);
  const second = Number.parseInt(map.second ?? "0", 10);

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  return {
    year,
    month,
    day,
    weekday,
    hour,
    minute,
    second,
    ymd: `${year}-${mm}-${dd}`,
    mmdd: `${mm}-${dd}`,
    minutesOfDay: hour * 60 + minute,
    secondsOfDay: hour * 3600 + minute * 60 + second,
    nthOfWeekday: Math.floor((day - 1) / 7) + 1,
  };
}

/**
 * 任意の Date を日本標準時（Asia/Tokyo）基準の日時パーツへ変換する。
 */
export function getJstDateParts(date: Date): JstDateParts {
  const { year, month, day, weekday, minutesOfDay, ymd, mmdd, nthOfWeekday } =
    getJstNumericParts(date);
  return { year, month, day, weekday, minutesOfDay, ymd, mmdd, nthOfWeekday };
}

/**
 * 任意の Date を日本標準時（Asia/Tokyo）基準の秒付き日時パーツへ変換する。
 */
export function getJstDateTimeParts(date: Date): JstDateTimeParts {
  const { year, month, day, weekday, hour, minute, second, ymd, secondsOfDay } =
    getJstNumericParts(date);
  return {
    year,
    month,
    day,
    weekday,
    hour,
    minute,
    second,
    ymd,
    secondsOfDay,
  };
}

function parseYmdDate(
  ymd: string,
): { year: number; month: number; day: number; weekday: number } | null {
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
  return { year, month, day, weekday: dt.getUTCDay() };
}

/**
 * YYYY-MM-DD 形式の日付を検証し、UTC計算用曜日 (0=日..6=土) を返す。
 */
export function parseYmdWithWeekday(
  ymd: string,
): { ymd: string; weekday: number } | null {
  const parsed = parseYmdDate(ymd);
  return parsed ? { ymd: ymd.trim(), weekday: parsed.weekday } : null;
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
 * YYYY-MM-DD と HH:MM 文字列を JST (+09:00) の Date へ変換する。
 */
export function parseJstDateTimeInput(ymd: string, hhmm: string): Date | null {
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  const date = parseYmdDate(ymd);
  if (!date || !timeMatch) return null;

  const hour = Number.parseInt(timeMatch[1], 10);
  const minute = Number.parseInt(timeMatch[2], 10);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${ymd.trim()}T${hh}:${mm}:00+09:00`);
}
