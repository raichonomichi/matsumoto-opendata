import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { areaCompareDatasetSchema } from "../../src/lib/area-compare-schema";
import { DISTRICT_SPECS } from "./curation";
import {
  buildDistrictFacilitiesMap,
  createSpatialDistrictResolver,
  decodeMatsumotoSmallAreasTopoJson,
  findContainingSmallArea,
  parseDistrictAgePopulationTsv,
  parseDistrictAreaTsv,
  parseDistrictChokaiPopulationTsv,
  parseGtfsBusStopsForDistricts,
  parseLinkDataKominkanSupplements,
  parseRailwayStationsGeoJson,
  parseWagmapFacilities,
} from "./parsers";

describe("area-compare pipeline parsers", () => {
  it("parses chikuchoukaibetsu TSV and aggregates district totals", () => {
    const sample = [
      "#LINK",
      "#file_name\tchikuchoukaibetsu_202612",
      "#property\t地区名\t町会名\t世帯数\t男\t女\t計",
      "1\t第一\t伊勢町１丁目\t11\t8\t8\t16",
      "2\t第一\t中町１丁目　\t55\t43\t49\t92",
      "3\t波田\t波田１区\t100\t120\t130\t250",
    ].join("\n");

    const parsed = parseDistrictChokaiPopulationTsv(sample);
    expect(parsed.ym).toBe("2026-12");
    expect(parsed.asOfDate).toBe("2026-12-01");
    expect(parsed.byDistrict.get("第一")).toEqual({
      districtName: "第一",
      households: 66,
      male: 51,
      female: 57,
      total: 108,
      chokaiCount: 2,
      chokaiNames: ["伊勢町１丁目", "中町１丁目"],
    });
  });

  it("parses district age breakdown TSV into youth, working, and elderly buckets", () => {
    const sample = [
      "#LINK",
      "#property\t地区名\t0歳男\t0歳女\t14歳男\t15歳女\t64歳男\t65歳女\t100歳以上男",
      "1\t第一\t2\t3\t5\t10\t20\t7\t3",
    ].join("\n");

    const parsed = parseDistrictAgePopulationTsv(sample);
    expect(parsed.get("第一")).toEqual({
      districtName: "第一",
      youth0to14: 10,
      working15to64: 30,
      elderly65Plus: 10,
      total: 50,
    });
  });

  it("parses district area TSV with latest year and combined area exclusions", () => {
    const sample = [
      "#property\t地区\t時間軸コード\t面積(k㎡)\t世帯数\t男\t女",
      "1\t本庁管内\t2022001010\t19.95\t38000\t39000\t40000",
      "2\t本庁管内\t2023001010\t19.95\t38500\t39100\t40100",
      "3\t寿地区\t2023001010\t9.47\t6186\t6832\t6938",
      "4\t寿台地区\t2023001010\t9.47\t1316\t1219\t1413",
      "5\t波田地区\t2023001010\t59.4\t6406\t7472\t7927",
    ].join("\n");

    const parsed = parseDistrictAreaTsv(sample);
    expect(parsed.asOfYear).toBe(2023);
    expect(parsed.centralCombinedKm2).toBe(19.95);
    expect(parsed.kotobukiCombinedKm2).toBe(9.47);
    expect(parsed.areaByDistrictName.get("波田")).toBe(59.4);
    expect(parsed.areaByDistrictName.has("第一")).toBe(false);
    expect(parsed.areaByDistrictName.has("寿")).toBe(false);
    expect(parsed.areaByDistrictName.has("寿台")).toBe(false);
  });

  it("supplements missing Sasaga and Imai kominkan from LinkData rdf1s9911i", () => {
    const tsv = [
      "#property\t施設番号\t施設名\t所在地\t地域区分\t所属コード\t部局名\t課名\t区分\t電話番号\t利用可能曜日\t開始時間\t終了時間",
      "1\t18\t中央公民館\t中央1-18-1\t第一\t13190000\t教育委員会\t生涯学習課\t公民館\t0263-32-1132\t月;火\t9:00\t22:00",
      "2\t\t笹賀農村環境改善センター（笹賀公民館）\t笹賀2929\t笹賀\t13190000\t教育委員会\t生涯学習課\t公民館\t0263-58-2046\t月;火;水;木;金;土;日\t9:00\t22:00",
    ].join("\n");

    const existing = parseWagmapFacilities([
      "施設番号,施設名,所在地,地域区分,区分,経度,緯度\n18,中央公民館,中央1-18-1,第一,公民館,137.96,36.23",
    ]);
    const supplements = parseLinkDataKominkanSupplements(tsv, existing);
    expect(supplements).toHaveLength(1);
    expect(supplements[0]?.district).toBe("笹賀");
    expect(supplements[0]?.name).toBe("笹賀農村環境改善センター（笹賀公民館）");
  });

  it("normalizes Wagmap 征矢野 to 鎌田 and aggregates district facilities", () => {
    const csv = [
      "施設番号,施設名,所在地,地域区分,区分,利用可能曜日,開始時間,終了時間,経度,緯度",
      "7,中央図書館,蟻ヶ崎2-4-40,城北,図書館,火;水;木;金;土;日,9:30,19:00,137.9676,36.2439",
      "100,第一地区公民館,中央1-18-1,第一,公民館,月;火;水;木;金;土,9:00,22:00,137.9690,36.2330",
      "200,征矢野両島公園,征矢野1-862,征矢野,公園・緑地,,,,137.9538,36.2252",
      "300,今井小学校実習地,塩尻市洗馬,,小学校,,,,137.96,36.23",
    ].join("\n");

    const facilities = parseWagmapFacilities([csv]);
    expect(facilities.some((f) => f.district === "征矢野")).toBe(false);
    expect(facilities.find((f) => f.facilityNumber === "200")?.district).toBe(
      "鎌田",
    );
    expect(facilities.find((f) => f.facilityNumber === "300")).toBeUndefined();

    const byDist = buildDistrictFacilitiesMap(facilities);
    expect(byDist.get("城北")?.counts.libraries).toBe(1);
    expect(byDist.get("第一")?.counts.kominkan).toBe(1);
    expect(byDist.get("鎌田")?.counts.parks).toBe(1);
  });

  it("excludes ancillary grounds, former schools, and suspended branch schools from school counts", () => {
    const csv = [
      "施設番号,施設名,所在地,地域区分,区分,利用可能曜日,開始時間,終了時間,経度,緯度",
      "10,寿小学校,大字寿豊丘1004,寿,小学校,,,,137.98,36.19",
      "11,寿小学校実習地,寿中2丁目1444-21,寿,小学校,,,,137.98,36.19",
      "12,明善小学校,大字寿豊丘813,寿,小学校,,,,137.98,36.19",
      "20,四賀小学校,会田1113,四賀,小学校,,,,137.99,36.38",
      "21,旧五常小学校,五常6391,四賀,小学校,,,,137.99,36.35",
      "22,会田中学校,会田8923,四賀,中学校,,,,137.99,36.38",
      "30,山辺小学校,大字入山辺34,入山辺,小学校,,,,138.00,36.22",
      "31,山辺小美ヶ原分校,大字入山辺8961-1356,入山辺,小学校,,,,138.10,36.20",
    ].join("\n");

    const facilities = parseWagmapFacilities([csv]);
    const byDist = buildDistrictFacilitiesMap(facilities);

    expect(byDist.get("寿")?.counts.elementarySchools).toBe(2);
    expect(byDist.get("寿")?.items.schools.map((s) => s.name)).toEqual([
      "寿小学校",
      "明善小学校",
    ]);

    expect(byDist.get("四賀")?.counts.elementarySchools).toBe(1);
    expect(byDist.get("四賀")?.counts.juniorHighSchools).toBe(1);
    expect(byDist.get("四賀")?.items.schools.map((s) => s.name)).toEqual([
      "四賀小学校",
      "会田中学校",
    ]);

    expect(byDist.get("入山辺")?.counts.elementarySchools).toBe(1);
    expect(byDist.get("入山辺")?.items.schools.map((s) => s.name)).toEqual([
      "山辺小学校",
    ]);
  });

  it("decodes TopoJSON polygons, assigns stations/bus stops, and excludes out-of-city points", () => {
    const topoJson = JSON.stringify({
      type: "Topology",
      arcs: [
        [
          [137.96, 36.228],
          [137.972, 36.228],
          [137.972, 36.235],
          [137.96, 36.235],
          [137.96, 36.228],
        ],
        [
          [137.85, 36.195],
          [137.865, 36.195],
          [137.865, 36.205],
          [137.85, 36.205],
          [137.85, 36.195],
        ],
      ],
      objects: {
        town: {
          type: "GeometryCollection",
          geometries: [
            {
              type: "Polygon",
              arcs: [[0]],
              properties: { KEY_CODE: "20202023001", S_NAME: "深志一丁目" },
            },
            {
              type: "Polygon",
              arcs: [[1]],
              properties: { KEY_CODE: "20202112003", S_NAME: "波田五区" },
            },
          ],
        },
      },
    });

    const smallAreas = decodeMatsumotoSmallAreasTopoJson(topoJson);
    expect(smallAreas).toHaveLength(2);
    expect(findContainingSmallArea(137.965, 36.231, smallAreas)?.name).toBe(
      "深志一丁目",
    );
    expect(findContainingSmallArea(137.91, 36.25, smallAreas)).toBeNull();

    const facilities = parseWagmapFacilities([
      [
        "施設番号,施設名,所在地,地域区分,区分,経度,緯度",
        "1,松本駅自転車,深志1,第一,駐車場・駐輪場,137.9651,36.2308",
        "2,波田公民館,波田4417-1,波田,公民館,137.856,36.200",
      ].join("\n"),
    ]);

    const resolver = createSpatialDistrictResolver(smallAreas, facilities);

    const stationsGeoJson = JSON.stringify({
      features: [
        {
          geometry: { type: "Point", coordinates: [137.9646, 36.2303] },
          properties: {
            N02_005: "松本",
            N02_003: "篠ノ井線",
            N02_004: "東日本旅客鉄道",
          },
        },
        {
          geometry: { type: "Point", coordinates: [137.8564, 36.2004] },
          properties: {
            N02_005: "波田",
            N02_003: "上高地線",
            N02_004: "アルピコ交通",
          },
        },
        {
          geometry: { type: "Point", coordinates: [137.918, 36.2501] },
          properties: {
            N02_005: "梓橋",
            N02_003: "大糸線",
            N02_004: "東日本旅客鉄道",
          },
        },
      ],
    });

    const stationsByDist = parseRailwayStationsGeoJson(
      stationsGeoJson,
      resolver,
    );
    expect(stationsByDist.get("第一")?.[0]?.name).toBe("松本");
    expect(stationsByDist.get("第一")?.[0]?.boundaryNote).toContain("境界");
    expect(stationsByDist.get("波田")?.[0]?.name).toBe("波田");
    expect(
      Array.from(stationsByDist.values())
        .flat()
        .some((s) => s.name === "梓橋"),
    ).toBe(false);

    const busResult = parseGtfsBusStopsForDistricts(
      [
        {
          feedId: "guruttomatsumotobus1",
          feedInfoCsv: "feed_start_date,feed_end_date\n20260801,20280331\n",
          routesCsv: "route_id,route_short_name\n10,信大横田循環線\n",
          tripsCsv: "trip_id,route_id\nt1,10\n",
          stopsCsv: [
            "stop_id,stop_name,stop_lat,stop_lon",
            "s1,松本駅お城口,36.2308,137.9651",
            "s2,松本駅アルプス口,36.2305,137.9636",
            "s3,梓橋駅,36.2506,137.9181",
          ].join("\n"),
          stopTimesCsv: ["trip_id,stop_id", "t1,s1", "t1,s2", "t1,s3"].join(
            "\n",
          ),
        },
      ],
      resolver,
    );

    expect(busResult.mappedStopCount).toBe(2);
    expect(busResult.outsideCityStopCount).toBe(1);
    expect(busResult.byDistrict.get("第一")?.busStops[0]?.name).toBe(
      "松本駅お城口",
    );
    expect(busResult.byDistrict.get("田川")?.busStops[0]?.name).toBe(
      "松本駅アルプス口",
    );
  });

  it("validates generated src/data/area-compare.json against schema and 35 districts", async () => {
    const raw = await readFile(
      path.resolve("src/data/area-compare.json"),
      "utf-8",
    );
    const parsed = areaCompareDatasetSchema.parse(JSON.parse(raw));
    expect(parsed.districts).toHaveLength(DISTRICT_SPECS.length);
    expect(parsed.cityTotals.librariesTotal).toBe(11);
    expect(parsed.cityTotals.kominkanTotal).toBe(37);
    expect(parsed.cityTotals.stationCount).toBe(20);
    expect(parsed.cityTotals.mappedBusStopCount).toBeGreaterThanOrEqual(600);
    for (const d of parsed.districts) {
      expect(d.facilities.counts.kominkan).toBeGreaterThanOrEqual(1);
    }
    expect(
      parsed.districts.find((d) => d.id === "kotobuki")?.areaReference.status,
    ).toBe("aggregated");
    const totalElementary = parsed.districts.reduce(
      (sum, d) => sum + d.facilities.counts.elementarySchools,
      0,
    );
    const totalJuniorHigh = parsed.districts.reduce(
      (sum, d) => sum + d.facilities.counts.juniorHighSchools,
      0,
    );
    expect(totalElementary).toBe(28);
    expect(totalJuniorHigh).toBe(19);
    expect(
      parsed.districts.find((d) => d.id === "kotobuki")?.facilities.counts
        .elementarySchools,
    ).toBe(2);
    expect(
      parsed.districts.find((d) => d.id === "shiga")?.facilities.counts
        .elementarySchools,
    ).toBe(1);
    expect(
      parsed.districts.find((d) => d.id === "iriyamabe")?.facilities.counts
        .elementarySchools,
    ).toBe(1);
  });
});
