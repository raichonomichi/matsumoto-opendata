import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDaytimeBusDataset,
  type MhlwMatchedFacility,
  parseRawDaytimeGtfsFeed,
} from "../../pipelines/daytime-bus/parsers";
import {
  formatDurationMinutes,
  formatMinutesToHHMM,
  formatYmdWithWeekday,
  getJstDateTimeParts,
  parseHHMMToMinutes,
  parseYmdWithWeekday,
  planDaytimeRoundTrip,
} from "./daytime-bus-engine";
import {
  type DaytimeBusDataset,
  daytimeBusDatasetSchema,
} from "./daytime-bus-schema";

async function loadGeneratedDataset(): Promise<DaytimeBusDataset> {
  const raw = await readFile(
    path.resolve("src/data/daytime-bus.json"),
    "utf-8",
  );
  return daytimeBusDatasetSchema.parse(JSON.parse(raw));
}

describe("daytime-bus utility helpers", () => {
  it("parses dates, times, and formats durations cleanly", () => {
    expect(parseYmdWithWeekday("2026-12-02")).toEqual({
      ymd: "2026-12-02",
      weekday: 3,
    });
    expect(parseYmdWithWeekday("2026-02-30")).toBeNull();
    expect(parseYmdWithWeekday("invalid")).toBeNull();

    expect(parseHHMMToMinutes("09:30")).toBe(570);
    expect(parseHHMMToMinutes("24:00")).toBeNull();
    expect(parseHHMMToMinutes("12:60")).toBeNull();

    expect(formatDurationMinutes(15)).toBe("15分");
    expect(formatDurationMinutes(60)).toBe("1時間");
    expect(formatDurationMinutes(95)).toBe("1時間35分");
    expect(formatYmdWithWeekday("2026-12-02", 3)).toBe("12/2(水)");

    const jst = getJstDateTimeParts(new Date("2026-12-02T00:15:00Z"));
    expect(jst.ymd).toBe("2026-12-02");
    expect(jst.hour).toBe(9);
  });
});

describe("daytime-bus engine PDF verification & edge cases (real dataset)", () => {
  it("matches official PDF timetable for weekday hospital visit (北市内線 123452.pdf)", async () => {
    const dataset = await loadGeneratedDataset();

    // Case A: 西まわり 81系統 (松本駅お城口 21番のりば 08:45 -> 信大病院玄関前 09:00) & 80系統復路 (11:45 -> 12:00)
    const westPlan = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:10",
      returnAfterTime: "11:30",
    });
    expect(westPlan.status).toBe("roundtrip_available");
    expect(westPlan.dayPatternLabel).toBe("平日ダイヤ");
    expect(westPlan.recommendedOutbound).toMatchObject({
      routeName: "北市内線",
      boardStopName: "松本駅お城口",
      boardPlatformCode: "21",
      alightStopName: "信大病院玄関前",
      departureMinutes: 8 * 60 + 45,
      arrivalMinutes: 9 * 60,
      durationMinutes: 15,
      timetablePdfUrl:
        "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123452.pdf",
    });
    expect(westPlan.recommendedReturn).toMatchObject({
      routeName: "北市内線",
      boardStopName: "信大病院玄関前",
      alightStopName: "松本駅お城口",
      departureMinutes: 11 * 60 + 45,
      arrivalMinutes: 12 * 60,
      durationMinutes: 15,
    });

    // Case B: 09:30まで着指定時は 東まわり 100系統 (09:00 -> 信大病院南口 09:14) も PDF 123452.pdf と一致
    const eastPlan = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:30",
      returnAfterTime: "11:30",
    });
    expect(eastPlan.status).toBe("roundtrip_available");
    expect(eastPlan.recommendedOutbound).toMatchObject({
      routeName: "北市内線",
      boardStopName: "松本駅お城口",
      boardPlatformCode: "21",
      alightStopName: "信大病院南口",
      departureMinutes: 9 * 60,
      arrivalMinutes: 9 * 60 + 14,
      durationMinutes: 14,
    });
    expect(eastPlan.recommendedReturn).toMatchObject({
      routeName: "北市内線",
      boardStopName: "信大病院南口",
      alightStopName: "松本駅お城口",
      departureMinutes: 11 * 60 + 45,
      arrivalMinutes: 12 * 60,
      durationMinutes: 15,
    });
  });

  it("matches official PDF timetables for weekend shopping visits (東コース 123455.pdf & 山形線 123467.pdf)", async () => {
    const dataset = await loadGeneratedDataset();

    // イオンモール松本: タウンスニーカー東コース (22番のりば 10:20 -> 日ノ出町 10:28, 帰り 12:08 -> 12:23)
    const aeonPlan = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "aeon-mall-matsumoto",
      dateYmd: "2026-12-06",
      arriveByTime: "10:30",
      returnAfterTime: "12:00",
    });
    expect(aeonPlan.status).toBe("roundtrip_available");
    expect(aeonPlan.dayPatternLabel).toBe("土休日ダイヤ");
    expect(aeonPlan.recommendedOutbound).toMatchObject({
      routeName: "タウンスニーカー東コース",
      boardStopName: "松本駅お城口",
      boardPlatformCode: "22",
      alightStopName: "日ノ出町",
      departureMinutes: 10 * 60 + 20,
      arrivalMinutes: 10 * 60 + 28,
      durationMinutes: 8,
      timetablePdfUrl:
        "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123455.pdf",
    });
    expect(aeonPlan.recommendedReturn).toMatchObject({
      routeName: "タウンスニーカー東コース",
      boardStopName: "日ノ出町",
      alightStopName: "松本駅お城口",
      departureMinutes: 12 * 60 + 8,
      arrivalMinutes: 12 * 60 + 23,
      durationMinutes: 15,
    });

    // アイシティ21: 山形線 土休日 (松本バスターミナル 5番のりば 09:40 -> アイシティ２１前 10:06, 帰り 14:07 -> 14:38)
    const icityPlan = planDaytimeRoundTrip(dataset, {
      originStopName: "松本バスターミナル",
      facilityId: "icity21",
      dateYmd: "2026-12-06",
      arriveByTime: "10:30",
      returnAfterTime: "13:30",
    });
    expect(icityPlan.status).toBe("roundtrip_available");
    expect(icityPlan.recommendedOutbound).toMatchObject({
      routeName: "山形線",
      boardStopName: "松本バスターミナル",
      boardPlatformCode: "5",
      alightStopName: "アイシティ２１前",
      departureMinutes: 9 * 60 + 40,
      arrivalMinutes: 10 * 60 + 6,
      durationMinutes: 26,
      timetablePdfUrl:
        "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123467.pdf",
    });
    expect(icityPlan.recommendedReturn).toMatchObject({
      routeName: "山形線",
      boardStopName: "アイシティ２１前",
      alightStopName: "松本バスターミナル",
      departureMinutes: 14 * 60 + 7,
      arrivalMinutes: 14 * 60 + 38,
      durationMinutes: 31,
    });
  });

  it("picks shortest leg on circular double-visit trips (タウンスニーカー南コース 123456.pdf) and preserves arrival/departure gap (南部循環線)", async () => {
    const dataset = await loadGeneratedDataset();

    // タウンスニーカー南コース: 相澤病院は 1便で :01 と :12 の2回停車する
    // 往路 08:55 -> 相澤病院 09:01 (6分) が選ばれ 09:12 (17分) ではない
    // 復路 相澤病院 10:12 -> 松本駅お城口 10:22 (10分) が選ばれ 10:01 (21分) ではない
    const southLoop = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "aizawa-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:10",
      returnAfterTime: "10:00",
    });
    expect(southLoop.status).toBe("roundtrip_available");
    expect(southLoop.recommendedOutbound).toMatchObject({
      routeName: "タウンスニーカー南コース",
      boardStopName: "松本駅お城口",
      boardPlatformCode: "21",
      alightStopName: "相澤病院",
      departureMinutes: 8 * 60 + 55,
      arrivalMinutes: 9 * 60 + 1,
      durationMinutes: 6,
    });
    expect(southLoop.recommendedReturn).toMatchObject({
      routeName: "タウンスニーカー南コース",
      boardStopName: "相澤病院",
      alightStopName: "松本駅お城口",
      departureMinutes: 10 * 60 + 12,
      arrivalMinutes: 10 * 60 + 22,
      durationMinutes: 10,
    });

    // 南部循環線: 松本駅アルプス口 -> 相澤病院 (08:35着 / 08:40発 の便と 09:45着 / 09:50発 の便)
    const nanbuPlan = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅アルプス口",
      facilityId: "aizawa-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "08:50",
      returnAfterTime: "08:38",
    });
    expect(nanbuPlan.status).toBe("roundtrip_available");
    expect(nanbuPlan.recommendedOutbound).toMatchObject({
      routeName: "南部循環線",
      departureMinutes: 8 * 60,
      arrivalMinutes: 8 * 60 + 35,
    });
    // First return uses departureMinutes=08:40 (not arrivalMinutes=08:35)
    expect(nanbuPlan.recommendedReturn).toMatchObject({
      routeName: "南部循環線",
      departureMinutes: 8 * 60 + 40,
      arrivalMinutes: 8 * 60 + 48,
    });
  });

  it("handles holiday & obon exceptions and detects suspended days with next operating date", async () => {
    const dataset = await loadGeneratedDataset();

    // 2026-08-13 (Thu, お盆特例 -> 土休日ダイヤ): 北市内線は土休日ダイヤ 09:45 -> 10:00 で運行
    const obonHospital = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-08-13",
      arriveByTime: "10:15",
      returnAfterTime: "12:00",
    });
    expect(obonHospital.status).toBe("roundtrip_available");
    expect(obonHospital.dayPatternLabel).toBe("祝日・お盆特例（土休日ダイヤ）");
    expect(obonHospital.recommendedOutbound?.departureMinutes).toBe(
      9 * 60 + 45,
    );
    expect(obonHospital.recommendedOutbound?.arrivalMinutes).toBe(10 * 60);

    // 2026-11-23 (Mon, 勤労感謝の日): 朝日・波田線(コミバス)は祝日運休 -> suspended_day, 次回 2026-11-24(火)
    const holidaySuspended = planDaytimeRoundTrip(dataset, {
      originStopName: "波田駅",
      facilityId: "matsumoto-city-hospital",
      dateYmd: "2026-11-23",
      arriveByTime: "10:00",
      returnAfterTime: "12:00",
    });
    expect(holidaySuspended.status).toBe("suspended_day");
    expect(holidaySuspended.dayPatternLabel).toBe(
      "祝日・お盆特例（土休日ダイヤ）",
    );
    expect(holidaySuspended.usableOutboundTrips).toEqual([]);
    expect(holidaySuspended.usableReturnTrips).toEqual([]);
    expect(holidaySuspended.nextOperatingDate?.ymd).toBe("2026-11-24");

    // 2026-12-06 (Sun): 南部循環線は日曜運休 -> suspended_day, 次回 2026-12-07(月)
    const sundayNanbu = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅アルプス口",
      facilityId: "aeon-minami-matsumoto",
      dateYmd: "2026-12-06",
      arriveByTime: "11:00",
      returnAfterTime: "13:00",
    });
    expect(sundayNanbu.status).toBe("suspended_day");
    expect(sundayNanbu.usableOutboundTrips).toEqual([]);
    expect(sundayNanbu.usableReturnTrips).toEqual([]);
    expect(sundayNanbu.nextOperatingDate?.ymd).toBe("2026-12-07");

    // 2028-04-01 (有効期間外): suspended_day & nextOperatingDate = null
    const outOfPeriod = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "aeon-mall-matsumoto",
      dateYmd: "2028-04-01",
      arriveByTime: "10:30",
      returnAfterTime: "12:00",
    });
    expect(outOfPeriod.status).toBe("suspended_day");
    expect(outOfPeriod.dayPatternLabel).toBe("ダイヤ有効期間外");
    expect(outOfPeriod.nextOperatingDate).toBeNull();
  });

  it("distinguishes no_return_on_day vs no_return_after_target_time and never guides unusable return buses", async () => {
    const dataset = await loadGeneratedDataset();

    // 月曜午後 (2026-12-07) ツルヤ並柳店: 往路 14:30->14:43 はあるが、最終復路 12:02 の後のため帰れない
    const mondayAfternoonTsuruya = planDaytimeRoundTrip(dataset, {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-07",
      arriveByTime: "15:00",
      returnAfterTime: "15:30",
    });
    expect(mondayAfternoonTsuruya.status).toBe("no_return_bus");
    expect(mondayAfternoonTsuruya.noReturnReason).toBe("no_return_on_day");
    expect(mondayAfternoonTsuruya.usableReturnTrips).toEqual([]);
    expect(mondayAfternoonTsuruya.recommendedReturn).toBeNull();
    expect(
      formatMinutesToHHMM(
        mondayAfternoonTsuruya.latestReturnDepartureMinutes ?? 0,
      ),
    ).toBe("12:02");

    // 月曜午前 (2026-12-07) ツルヤ並柳店: 10:30->10:43 到着後 12:02 復路はあるが、帰り目安 13:00 以降はない
    const mondayAfterTarget = planDaytimeRoundTrip(dataset, {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-07",
      arriveByTime: "11:00",
      returnAfterTime: "13:00",
    });
    expect(mondayAfterTarget.status).toBe("no_return_bus");
    expect(mondayAfterTarget.noReturnReason).toBe(
      "no_return_after_target_time",
    );
    expect(mondayAfterTarget.usableReturnTrips).toEqual([]);
    expect(mondayAfterTarget.recommendedReturn).toBeNull();

    // 月曜午前 帰り目安 11:30 なら 10:30->10:43 / 12:02->12:20 で往復成立
    const mondayMorningOk = planDaytimeRoundTrip(dataset, {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-07",
      arriveByTime: "11:00",
      returnAfterTime: "11:30",
    });
    expect(mondayMorningOk.status).toBe("roundtrip_available");
    expect(mondayMorningOk.recommendedOutbound?.departureMinutes).toBe(
      10 * 60 + 30,
    );
    expect(mondayMorningOk.recommendedReturn?.departureMinutes).toBe(
      12 * 60 + 2,
    );

    // 月曜 到着希望 15:00・帰り目安 11:30 時、12:30/14:30着は12:02最終復路後のため候補から除外され 10:30 のみ案内する
    const mondayWideWindow = planDaytimeRoundTrip(dataset, {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-07",
      arriveByTime: "15:00",
      returnAfterTime: "11:30",
    });
    expect(mondayWideWindow.status).toBe("roundtrip_available");
    expect(mondayWideWindow.usableOutboundTrips).toHaveLength(1);
    expect(mondayWideWindow.usableOutboundTrips[0]?.departureMinutes).toBe(
      10 * 60 + 30,
    );
    expect(mondayWideWindow.recommendedOutbound?.departureMinutes).toBe(
      10 * 60 + 30,
    );
    expect(mondayWideWindow.recommendedReturn?.departureMinutes).toBe(
      12 * 60 + 2,
    );

    // 火曜 (2026-12-08) ツルヤ並柳店は運休 -> suspended_day, 次回運行は 2026-12-09 (水)
    const tuesdayTsuruya = planDaytimeRoundTrip(dataset, {
      originStopName: "バスターミナル北",
      facilityId: "tsuruya-namiyanagi",
      dateYmd: "2026-12-08",
      arriveByTime: "11:00",
      returnAfterTime: "11:30",
    });
    expect(tuesdayTsuruya.status).toBe("suspended_day");
    expect(tuesdayTsuruya.nextOperatingDate?.ymd).toBe("2026-12-09");
  });

  it("returns no_outbound_by_target, no_direct_route, and uncovered_route cleanly with zero trips", async () => {
    const dataset = await loadGeneratedDataset();

    // 到着希望時刻 06:40 までに間に合う信大病院便はなし（始発着 06:50）
    const tooEarly = planDaytimeRoundTrip(dataset, {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "06:40",
      returnAfterTime: "10:00",
    });
    expect(tooEarly.status).toBe("no_outbound_by_target");
    expect(tooEarly.usableOutboundTrips).toEqual([]);
    expect(tooEarly.recommendedOutbound).toBeNull();
    expect(tooEarly.usableReturnTrips).toEqual([]);
    expect(tooEarly.earliestOutboundArrivalMinutes).toBe(6 * 60 + 50);

    // 直通なし: 南松本駅 -> 信州大学医学部附属病院
    const noDirect = planDaytimeRoundTrip(dataset, {
      originStopName: "南松本駅",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:30",
      returnAfterTime: "11:30",
    });
    expect(noDirect.status).toBe("no_direct_route");
    expect(noDirect.usableOutboundTrips).toEqual([]);
    expect(noDirect.usableReturnTrips).toEqual([]);

    // 同一停留所（相澤病院 -> 相澤病院）を乗換えなしループ案内しない
    const sameStop = planDaytimeRoundTrip(dataset, {
      originStopName: "相澤病院",
      facilityId: "aizawa-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "10:00",
      returnAfterTime: "11:00",
    });
    expect(sameStop.status).toBe("no_direct_route");
    expect(sameStop.usableOutboundTrips).toEqual([]);

    // 未収録路線: 浅間温泉 -> 信州大学医学部附属病院
    const uncovered = planDaytimeRoundTrip(dataset, {
      originStopName: "浅間温泉",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:30",
      returnAfterTime: "11:30",
    });
    expect(uncovered.status).toBe("uncovered_route");
    expect(uncovered.uncoveredRoutesForOrigin).toEqual(["新浅間線", "浅間線"]);
    expect(uncovered.usableOutboundTrips).toEqual([]);
    expect(uncovered.usableReturnTrips).toEqual([]);
  });

  it("safely ignores Object.prototype property names in uncoveredStops lookup", async () => {
    const dataset = await loadGeneratedDataset();
    const protoKeys = [
      "constructor",
      "hasOwnProperty",
      "isPrototypeOf",
      "propertyIsEnumerable",
      "toString",
      "valueOf",
      "toLocaleString",
      "__proto__",
    ];

    for (const key of protoKeys) {
      const res = planDaytimeRoundTrip(dataset, {
        originStopName: key,
        facilityId: "shinshu-univ-hospital",
        dateYmd: "2026-12-02",
        arriveByTime: "09:30",
        returnAfterTime: "11:30",
      });
      expect(res.status).toBe("uncovered_route");
      expect(Array.isArray(res.uncoveredRoutesForOrigin)).toBe(true);
      expect(res.uncoveredRoutesForOrigin).toEqual([]);
      expect(res.statusHeading).toContain("見つかりません");
    }

    const uncovered = planDaytimeRoundTrip(dataset, {
      originStopName: "浅間温泉",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:30",
      returnAfterTime: "11:30",
    });
    expect(uncovered.uncoveredRoutesForOrigin).toEqual(["新浅間線", "浅間線"]);
  });
});

describe("daytime-bus engine pickup/drop-off restriction unit test", () => {
  it("ignores drop-off only stops for boarding and pickup-only stops for alighting", () => {
    const feed1 = parseRawDaytimeGtfsFeed({
      feedId: "guruttomatsumotobus1",
      feedInfoCsv:
        "feed_publisher_name,feed_start_date,feed_end_date,feed_version\n松本市,20260801,20280331,test",
      routesCsv: [
        "route_id,route_long_name,route_color,route_text_color",
        "15,北市内線,31869B,FFFFFF",
        "21,山形線,B7DEE8,000000",
        "22,寿台線,FF00FF,FFFFFF",
        "25,並柳団地線,8064A2,FFFFFF",
      ].join("\n"),
      stopsCsv: [
        "stop_id,stop_name,platform_code",
        "119_03,松本駅お城口,21",
        "100_01,松本バスターミナル,5",
        "120_01,バスターミナル北,",
        "346_01,信大病院玄関前,",
        "350_02,信大病院南口,",
        "213_01,アイシティ２１前,",
        "294_01,まつもと医療センター前,",
      ].join("\n"),
      tripsCsv: [
        "route_id,service_id,trip_id,trip_headsign",
        "15,平日,t_drop_only,信大病院",
        "15,平日,t_valid_out,信大病院",
        "15,平日,t_valid_in,松本駅",
        "21,平日,t_y,山形",
        "22,平日,t_k,寿台",
        "25,平日,t_n,並柳",
      ].join("\n"),
      calendarCsv:
        "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n平日,1,1,1,1,1,0,0,20260801,20280331",
      stopTimesCsv: [
        "trip_id,arrival_time,departure_time,stop_id,stop_sequence,stop_headsign,pickup_type,drop_off_type",
        // t_drop_only: 松本駅お城口 is pickup_type=1 (cannot board) and 信大病院玄関前 is drop_off_type=1 (cannot alight)
        "t_drop_only,08:00:00,08:00:00,119_03,1,信大,1,0",
        "t_drop_only,08:15:00,08:15:00,346_01,2,信大,0,1",
        // t_valid_out: valid outbound 08:45 -> 09:00
        "t_valid_out,08:45:00,08:45:00,119_03,1,信大,0,1",
        "t_valid_out,09:00:00,09:00:00,346_01,2,信大,1,0",
        // t_valid_in: valid return 11:45 -> 12:00
        "t_valid_in,11:45:00,11:45:00,346_01,1,駅,0,1",
        "t_valid_in,11:45:00,11:45:00,350_02,2,駅,0,0",
        "t_valid_in,12:00:00,12:00:00,119_03,3,駅,1,0",
        "t_y,09:00:00,09:00:00,100_01,1,山,0,1",
        "t_y,09:20:00,09:20:00,213_01,2,山,1,0",
        "t_k,09:00:00,09:00:00,100_01,1,寿,0,1",
        "t_k,09:20:00,09:20:00,294_01,2,寿,1,0",
        "t_n,09:00:00,09:00:00,100_01,1,並,0,1",
        "t_n,09:10:00,09:10:00,120_01,2,並,1,0",
      ].join("\n"),
    });

    const feed2 = parseRawDaytimeGtfsFeed({
      feedId: "guruttomatsumotobus2",
      feedInfoCsv:
        "feed_publisher_name,feed_start_date,feed_end_date,feed_version\n松本市,20260801,20280331,test",
      routesCsv: [
        "route_id,route_long_name,route_color,route_text_color",
        "11,タウンスニーカー東コース,33CC33,FFFFFF",
        "12,タウンスニーカー南コース,0066FF,FFFFFF",
        "13,南部循環線,FF99CC,000000",
        "17,南松本・山形線,FF9900,FFFFFF",
        "18,梓川・波田線,33CCFF,000000",
        "19,村井・山形線,00B050,FFFFFF",
        "20,朝日・波田線,16365C,FFFFFF",
        "28,中山線,33CC33,FFFFFF",
      ].join("\n"),
      stopsCsv: [
        "stop_id,stop_name,platform_code",
        "22_02,松本駅お城口,22",
        "23_01,バスターミナル北,",
        "10_01,松本駅アルプス口,31",
        "30_01,日ノ出町,",
        "36_01,秀峰学校前,",
        "41_01,相澤病院,",
        "358_01,イオン南松本,",
        "360_01,南松本駅,",
        "405_01,村井駅,",
        "406_01,波田駅,",
        "120_01,アイシティ２１,",
        "255_01,まつもと医療センター,",
        "133_01,松本市立病院,",
        "102_01,梓川診療所,",
        "313_01,ツルヤ並柳店,",
      ].join("\n"),
      tripsCsv: [
        "route_id,service_id,trip_id,trip_headsign",
        "11,平日,t11,東",
        "12,平日,t12,南",
        "13,平日,t13,南循",
        "17,平日,t17,南山",
        "18,平日,t18,梓",
        "19,平日,t19,村",
        "20,平日,t20,朝",
        "28,平日,t28,中",
      ].join("\n"),
      calendarCsv:
        "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n平日,1,1,1,1,1,0,0,20260801,20280331",
      stopTimesCsv: [
        "trip_id,arrival_time,departure_time,stop_id,stop_sequence,stop_headsign,pickup_type,drop_off_type",
        "t11,10:00:00,10:00:00,22_02,1,,0,1",
        "t11,10:08:00,10:08:00,30_01,2,,0,0",
        "t11,10:15:00,10:15:00,36_01,3,,1,0",
        "t12,10:00:00,10:00:00,22_02,1,,0,1",
        "t12,10:10:00,10:10:00,41_01,2,,1,0",
        "t13,10:00:00,10:00:00,10_01,1,,0,1",
        "t13,10:20:00,10:20:00,358_01,2,,1,0",
        "t17,10:00:00,10:00:00,360_01,1,,0,1",
        "t17,10:20:00,10:20:00,120_01,2,,1,0",
        "t18,10:00:00,10:00:00,406_01,1,,0,1",
        "t18,10:20:00,10:20:00,102_01,2,,1,0",
        "t19,10:00:00,10:00:00,405_01,1,,0,1",
        "t19,10:10:00,10:10:00,255_01,2,,1,0",
        "t20,10:00:00,10:00:00,406_01,1,,0,1",
        "t20,10:10:00,10:10:00,133_01,2,,1,0",
        "t28,10:00:00,10:00:00,23_01,1,,0,1",
        "t28,10:15:00,10:15:00,313_01,2,,1,0",
      ].join("\n"),
    });

    const mhlwMap = new Map<string, MhlwMatchedFacility>([
      [
        "2011205900410",
        {
          id: "2011205900410",
          officialName: "信州大学医学部附属病院",
          shortName: "信州大学医学部附属病院",
          prefectureCode: "20",
          cityCode: "202",
          address: "長野県松本市旭３丁目１－１",
          sourceFile: "01-1.csv",
        },
      ],
      [
        "2011205901130",
        {
          id: "2011205901130",
          officialName: "相澤病院",
          shortName: "相澤病院",
          prefectureCode: "20",
          cityCode: "202",
          address: "長野県松本市本庄２丁目５－１",
          sourceFile: "01-1.csv",
        },
      ],
      [
        "2011205900380",
        {
          id: "2011205900380",
          officialName: "まつもと医療センター",
          shortName: "まつもと医療センター",
          prefectureCode: "20",
          cityCode: "202",
          address: "長野県松本市村井町南２－２０－３０",
          sourceFile: "01-1.csv",
        },
      ],
      [
        "2011205902430",
        {
          id: "2011205902430",
          officialName: "松本市立病院",
          shortName: "松本市立病院",
          prefectureCode: "20",
          cityCode: "202",
          address: "長野県松本市波田４４１７－１８０",
          sourceFile: "01-1.csv",
        },
      ],
      [
        "2022206004820",
        {
          id: "2022206004820",
          officialName: "梓川診療所",
          shortName: "梓川診療所",
          prefectureCode: "20",
          cityCode: "202",
          address: "長野県松本市梓川梓２３４４－１",
          sourceFile: "02-1.csv",
        },
      ],
    ]);

    const ds = buildDaytimeBusDataset({
      feeds: [feed1, feed2],
      mhlwFacilities: mhlwMap,
      mhlwSnapshotDate: "2026-06-01",
      generatedAt: "2026-12-02",
    });

    const plan = planDaytimeRoundTrip(ds, {
      originStopName: "松本駅お城口",
      facilityId: "shinshu-univ-hospital",
      dateYmd: "2026-12-02",
      arriveByTime: "09:15",
      returnAfterTime: "11:00",
    });
    expect(plan.status).toBe("roundtrip_available");
    expect(plan.usableOutboundTrips).toHaveLength(1);
    expect(plan.usableOutboundTrips[0]?.tripId).toContain("t_valid_out");
  });
});
