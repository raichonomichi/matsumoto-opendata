import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DAYTIME_FLAG_CAN_ALIGHT,
  DAYTIME_FLAG_CAN_BOARD,
  daytimeBusDatasetSchema,
} from "../../src/lib/daytime-bus-schema";
import { PILOT_ROUTE_SPECS } from "./curation";
import {
  buildDaytimeBusDataset,
  type MhlwMatchedFacility,
  parseMhlwFacilityCsv,
  parseRawDaytimeGtfsFeed,
} from "./parsers";

function buildMinimalFeeds() {
  const feed1Routes = [
    "route_id,route_long_name,route_color,route_text_color",
    "10,信大横田循環線,FF9900,FFFFFF",
    "15,北市内線,31869B,FFFFFF",
    "21,山形線,B7DEE8,000000",
    "22,寿台線,FF00FF,FFFFFF",
    "25,並柳団地線,8064A2,FFFFFF",
  ].join("\n");

  const feed1Stops = [
    "stop_id,stop_name,platform_code",
    "119_03,松本駅お城口,21",
    "100_01,松本バスターミナル,5",
    "120_01,バスターミナル北,",
    "346_01,信大病院玄関前,",
    "350_02,信大病院南口,",
    "213_01,アイシティ２１前,",
    "294_01,まつもと医療センター前,",
    "402_01,浅間温泉,",
  ].join("\n");

  const feed1Trips = [
    "route_id,service_id,trip_id,trip_headsign",
    "15,平日,t_kitashinai_out,信大病院玄関前",
    "15,平日,t_kitashinai_in,松本駅お城口",
    "21,平日,t_yamagata,車庫前",
    "22,平日,t_kotobuki,小池四ツ角",
    "25,全日,t_namiyanagi,並柳団地南",
    "10,平日,t_asama_uncov,浅間温泉",
  ].join("\n");

  const feed1Cal = [
    "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
    "平日,1,1,1,1,1,0,0,20260801,20280331",
    "土休日,0,0,0,0,0,1,1,20260801,20280331",
    "全日,1,1,1,1,1,1,1,20260801,20280331",
  ].join("\n");

  const feed1StopTimes = [
    "trip_id,arrival_time,departure_time,stop_id,stop_sequence,stop_headsign,pickup_type,drop_off_type",
    "t_kitashinai_out,08:45:00,08:45:00,119_03,1,信大病院玄関前,0,1",
    "t_kitashinai_out,09:00:00,09:00:00,346_01,2,信大病院玄関前,1,0",
    "t_kitashinai_in,11:45:00,11:45:00,346_01,1,松本駅お城口,0,1",
    "t_kitashinai_in,11:45:00,11:45:00,350_02,2,松本駅お城口,0,0",
    "t_kitashinai_in,12:00:00,12:00:00,119_03,3,松本駅お城口,1,0",
    "t_yamagata,09:40:00,09:40:00,100_01,1,上大池,0,1",
    "t_yamagata,10:06:00,10:06:00,213_01,2,上大池,0,0",
    "t_kotobuki,09:00:00,09:00:00,100_01,1,小池四ツ角,0,1",
    "t_kotobuki,09:20:00,09:20:00,294_01,2,小池四ツ角,0,0",
    "t_namiyanagi,09:20:00,09:20:00,100_01,1,並柳団地南,0,1",
    "t_namiyanagi,09:30:00,09:30:00,120_01,2,並柳団地南,0,0",
    "t_asama_uncov,10:00:00,10:00:00,119_03,1,浅間温泉,0,1",
    "t_asama_uncov,10:20:00,10:20:00,402_01,2,浅間温泉,1,0",
  ].join("\n");

  const feed2Routes = [
    "route_id,route_long_name,route_color,route_text_color",
    "11,タウンスニーカー東コース,33CC33,FFFFFF",
    "12,タウンスニーカー南コース,0066FF,FFFFFF",
    "13,南部循環線,FF99CC,000000",
    "17,南松本・山形線,FF9900,FFFFFF",
    "18,梓川・波田線,33CCFF,000000",
    "19,村井・山形線,00B050,FFFFFF",
    "20,朝日・波田線,16365C,FFFFFF",
    "28,中山線,33CC33,FFFFFF",
  ].join("\n");

  const feed2Stops = [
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
  ].join("\n");

  const feed2Trips = [
    "route_id,service_id,trip_id,trip_headsign",
    "11,全日（TS）,t_east,松本駅お城口",
    "12,全日（TS）,t_south,松本駅お城口",
    "13,平日・土（南部）,t_nanbu,松本駅アルプス口",
    "17,平日（コミバス）,t_minami_y,アイシティ２１",
    "18,平日（コミバス）,t_azusa,梓川診療所",
    "19,平日（コミバス）,t_murai,アイシティ２１",
    "20,平日（コミバス）,t_asahi,松本市立病院",
    "28,月（中山）,t_nakayama_mon,古屋敷",
    "28,金（中山）,t_nakayama_fri,ツルヤ並柳店",
  ].join("\n");

  const feed2Cal = [
    "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
    "全日（TS）,1,1,1,1,1,1,1,20260801,20280331",
    "平日・土（南部）,1,1,1,1,1,1,0,20260801,20280331",
    "平日（コミバス）,1,1,1,1,1,0,0,20260801,20280331",
    "月（中山）,1,0,0,0,0,0,0,20260801,20280331",
    "金（中山）,0,0,0,0,1,0,0,20260801,20280331",
  ].join("\n");

  const feed2StopTimes = [
    "trip_id,arrival_time,departure_time,stop_id,stop_sequence,stop_headsign,pickup_type,drop_off_type",
    "t_east,10:00:00,10:00:00,22_02,1,イオンモール方面,0,1",
    "t_east,10:08:00,10:08:00,30_01,2,松本駅,0,0",
    "t_east,10:15:00,10:15:00,36_01,3,松本駅,0,0",
    "t_east,10:23:00,10:23:00,22_02,4,松本駅お城口,1,0",
    "t_south,07:35:00,07:35:00,22_02,1,相澤病院方面,0,1",
    "t_south,07:41:00,07:41:00,41_01,2,庄内方面,0,0",
    "t_south,07:52:00,07:52:00,41_01,3,松本駅,0,0",
    "t_south,08:02:00,08:02:00,22_02,4,松本駅お城口,1,0",
    "t_nanbu,08:00:00,08:00:00,10_01,1,イオン南松本経由,0,1",
    "t_nanbu,08:20:00,08:20:00,358_01,2,南松本駅,0,0",
    "t_nanbu,08:27:00,08:27:00,360_01,3,相澤病院,0,0",
    "t_nanbu,08:35:00,08:40:00,41_01,4,松本駅アルプス口,0,0",
    "t_nanbu,08:50:00,08:50:00,10_01,5,松本駅アルプス口,1,0",
    "t_minami_y,09:00:00,09:00:00,360_01,1,アイシティ２１,0,1",
    "t_minami_y,09:30:00,09:30:00,120_01,2,アイシティ２１,1,0",
    "t_azusa,09:00:00,09:00:00,406_01,1,梓川診療所,0,1",
    "t_azusa,09:20:00,09:20:00,102_01,2,梓川診療所,1,0",
    "t_murai,09:00:00,09:00:00,405_01,1,アイシティ２１,0,1",
    "t_murai,09:05:00,09:05:00,255_01,2,アイシティ２１,0,0",
    "t_murai,09:25:00,09:25:00,120_01,3,アイシティ２１,1,0",
    "t_asahi,09:00:00,09:00:00,406_01,1,松本市立病院,0,1",
    "t_asahi,09:10:00,09:10:00,133_01,2,松本市立病院,1,0",
    "t_nakayama_mon,10:30:00,10:30:00,23_01,1,古屋敷,0,1",
    "t_nakayama_mon,10:43:00,10:43:00,313_01,2,古屋敷,0,0",
    "t_nakayama_fri,09:01:00,09:01:00,23_01,1,ツルヤ並柳店,0,1",
    "t_nakayama_fri,09:35:00,09:35:00,313_01,2,ツルヤ並柳店,1,0",
  ].join("\n");

  const feed1 = parseRawDaytimeGtfsFeed({
    feedId: "guruttomatsumotobus1",
    feedInfoCsv:
      "feed_publisher_name,feed_start_date,feed_end_date,feed_version\n松本市,20260801,20280331,test",
    routesCsv: feed1Routes,
    stopsCsv: feed1Stops,
    tripsCsv: feed1Trips,
    calendarCsv: feed1Cal,
    stopTimesCsv: feed1StopTimes,
  });

  const feed2 = parseRawDaytimeGtfsFeed({
    feedId: "guruttomatsumotobus2",
    feedInfoCsv:
      "feed_publisher_name,feed_start_date,feed_end_date,feed_version\n松本市,20260801,20280331,test",
    routesCsv: feed2Routes,
    stopsCsv: feed2Stops,
    tripsCsv: feed2Trips,
    calendarCsv: feed2Cal,
    stopTimesCsv: feed2StopTimes,
  });

  return [feed1, feed2];
}

function buildMockMhlwMap(): Map<string, MhlwMatchedFacility> {
  const hospitalCsv = [
    "ID,正式名称,略称,都道府県コード,市区町村コード,所在地,休診日",
    "2011205900410,信州大学医学部附属病院,信州大学医学部附属病院,20,202,長野県松本市旭３丁目１－１,土日",
    "2011205901130,社会医療法人財団慈泉会　相澤病院,相澤病院,20,202,長野県松本市本庄２丁目５－１,土日",
    "2011205900380,独立行政法人国立病院機構まつもと医療センター,独立行政法人国立病院機構まつもと医療センター,20,202,長野県松本市村井町南２－２０－３０,土日",
    "2011205902430,松本市立病院,松本市立病院,20,202,長野県松本市波田４４１７－１８０,土日",
  ].join("\n");
  const clinicCsv = [
    "ID,正式名称,略称,都道府県コード,市区町村コード,所在地",
    "2022206004820,医療法人梓誠会　梓川診療所,梓川診療所,20,202,長野県松本市梓川梓２３４４－１",
  ].join("\n");

  return new Map([
    ...parseMhlwFacilityCsv({
      csvText: hospitalCsv,
      targetIds: new Set([
        "2011205900410",
        "2011205901130",
        "2011205900380",
        "2011205902430",
      ]),
      sourceFile: "01-1_hospital_facility_info_20260601.csv",
    }),
    ...parseMhlwFacilityCsv({
      csvText: clinicCsv,
      targetIds: new Set(["2022206004820"]),
      sourceFile: "02-1_clinic_facility_info_20260601.csv",
    }),
  ]);
}

describe("daytime-bus pipeline parsers & MHLW verification", () => {
  it("preserves terminal stops, arrival/departure minutes, boarding/alighting flags, and uncovered stops", () => {
    const dataset = buildDaytimeBusDataset({
      feeds: buildMinimalFeeds(),
      mhlwFacilities: buildMockMhlwMap(),
      mhlwSnapshotDate: "2026-06-01",
      generatedAt: "2026-12-02",
    });

    expect(dataset.stats.pilotRouteCount).toBe(12);
    expect(dataset.stats.uncoveredRouteCount).toBe(1);
    expect(dataset.uncoveredRoutes.map((r) => r.name)).toEqual([
      "信大横田循環線",
    ]);

    // 浅間温泉 only appears in uncovered route 信大横田循環線
    expect(dataset.uncoveredStops.浅間温泉).toEqual(["信大横田循環線"]);
    // 松本駅お城口 is served by pilot routes, so it must NOT be classified as uncoveredStop
    expect(dataset.uncoveredStops.松本駅お城口).toBeUndefined();

    // 南部循環線 at 相澤病院 keeps arrival=08:35 (515) and departure=08:40 (520)
    const nanbuTrip = dataset.trips.find((t) => t.id.endsWith("t_nanbu"));
    expect(nanbuTrip).toBeDefined();
    const aizawaStopIdx = dataset.stops.findIndex((s) => s.name === "相澤病院");
    const aizawaTuple = nanbuTrip?.stops.find((st) => st[0] === aizawaStopIdx);
    expect(aizawaTuple?.[1]).toBe(8 * 60 + 35);
    expect(aizawaTuple?.[2]).toBe(8 * 60 + 40);
    expect(aizawaTuple?.[5]).toBe(
      DAYTIME_FLAG_CAN_BOARD | DAYTIME_FLAG_CAN_ALIGHT,
    );

    // 北市内線 outbound terminal 信大病院玄関前 has canAlight=true, canBoard=false
    const shindaiOut = dataset.trips.find((t) =>
      t.id.endsWith("t_kitashinai_out"),
    );
    const lastTuple = shindaiOut?.stops[shindaiOut.stops.length - 1];
    expect(lastTuple?.[5]).toBe(DAYTIME_FLAG_CAN_ALIGHT);

    // 北市内線 origin 松本駅お城口 has canBoard=true, canAlight=false
    expect(shindaiOut?.stops[0]?.[5]).toBe(DAYTIME_FLAG_CAN_BOARD);

    // 中山線 Friday trip ends at ツルヤ並柳店 with pickup_type=1 -> canAlight only
    const nakayamaFri = dataset.trips.find((t) =>
      t.id.endsWith("t_nakayama_fri"),
    );
    expect(nakayamaFri?.stops[1]?.[5]).toBe(DAYTIME_FLAG_CAN_ALIGHT);
  });

  it("throws when MHLW medical facility verification fails or facility is outside Matsumoto", () => {
    const incompleteMhlw = buildMockMhlwMap();
    incompleteMhlw.delete("2022206004820");
    expect(() =>
      buildDaytimeBusDataset({
        feeds: buildMinimalFeeds(),
        mhlwFacilities: incompleteMhlw,
        mhlwSnapshotDate: "2026-06-01",
        generatedAt: "2026-12-02",
      }),
    ).toThrow(/MHLW verification record not found/);

    const outOfCityMhlw = buildMockMhlwMap();
    const existing = outOfCityMhlw.get("2022206004820");
    if (existing) {
      outOfCityMhlw.set("2022206004820", {
        ...existing,
        prefectureCode: "13",
        cityCode: "101",
        address: "東京都千代田区1-1",
      });
    }
    expect(() =>
      buildDaytimeBusDataset({
        feeds: buildMinimalFeeds(),
        mhlwFacilities: outOfCityMhlw,
        mhlwSnapshotDate: "2026-06-01",
        generatedAt: "2026-12-02",
      }),
    ).toThrow(/not in Matsumoto City/);
  });
});

describe("generated daytime-bus.json dataset integrity", () => {
  it("validates schema, 12 pilot routes, 22 uncovered routes, 9 facilities, and MHLW verification", async () => {
    const raw = await readFile(
      path.resolve("src/data/daytime-bus.json"),
      "utf-8",
    );
    const dataset = daytimeBusDatasetSchema.parse(JSON.parse(raw));

    expect(dataset.stats.pilotRouteCount).toBe(12);
    expect(dataset.stats.uncoveredRouteCount).toBe(22);
    expect(dataset.routes).toHaveLength(12);
    expect(dataset.uncoveredRoutes).toHaveLength(22);
    expect(dataset.facilities).toHaveLength(9);
    expect(dataset.stats.medicalFacilityCount).toBe(5);
    expect(dataset.stats.shoppingFacilityCount).toBe(4);
    expect(dataset.sources.mhlw.verifiedCount).toBe(5);

    // Every pilot route matches the curated spec
    const pdfByKey = new Map(
      PILOT_ROUTE_SPECS.map((spec) => [spec.key, spec.timetablePdfUrl]),
    );
    for (const route of dataset.routes) {
      expect(route.timetablePdfUrl).toBe(pdfByKey.get(route.key));
    }

    // Uncovered stops include 浅間温泉 -> 新浅間線・浅間線
    expect(dataset.uncoveredStops.浅間温泉).toEqual(["新浅間線", "浅間線"]);

    // 南部循環線 at 相澤病院 keeps 08:35 arrival and 08:40 departure
    const nanbuRouteIdx = dataset.routes.findIndex(
      (r) => r.key === "guruttomatsumotobus2:13",
    );
    const aizawaStopIdx = dataset.stops.findIndex((s) => s.name === "相澤病院");
    expect(nanbuRouteIdx).toBeGreaterThanOrEqual(0);
    expect(aizawaStopIdx).toBeGreaterThanOrEqual(0);
    const nanbu0835 = dataset.trips.find(
      (t) =>
        t.routeIndex === nanbuRouteIdx &&
        t.stops.some(
          (st) =>
            st[0] === aizawaStopIdx &&
            st[1] === 8 * 60 + 35 &&
            st[2] === 8 * 60 + 40,
        ),
    );
    expect(nanbu0835).toBeDefined();

    // Ensure no straight-line Haversine distance or clinic/store hours fields leaked into dataset
    expect(raw).not.toContain("haversine");
    for (const facility of dataset.facilities) {
      expect(facility.walkingAccessBasis).toContain("直線距離");
      if (facility.category === "medical") {
        expect(facility.mhlwVerification).not.toBeNull();
        expect(facility.mhlwVerification?.matchedAddress).toContain("松本市");
      } else {
        expect(facility.mhlwVerification).toBeNull();
      }
    }
  });
});
