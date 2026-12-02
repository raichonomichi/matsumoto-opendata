import { describe, expect, it } from "vitest";
import { buildOyakoOdekakeDataset } from "../build-oyako-odekake";
import { inferOyakoAreaGroup } from "./curation";
import {
  parseJidokanTableHtml,
  parseKodomoPlazaHtml,
  parsePublicFacilitiesCsv,
  parseTsudoiTableHtml,
  parseUpdatedDateFromMatsumotoHtml,
  type RawFacilityRecord,
} from "./parsers";

const SAMPLE_2449_HTML = `
<html><body>
<div class="date">更新日：2026年9月10日更新</div>
<table>
<thead><tr><th>施設名</th><th>住所</th><th>電話番号</th><th>指定管理者</th></tr></thead>
<tbody>
<tr>
  <td><a href="https://www.syakyo-matsumoto.or.jp/about/facilities/agatajidou.html">あがた児童センター</a><span class="external_link_text">＜外部リンク＞</span></td>
  <td><a href="/map/m62854.html">県１－３－２０</a></td>
  <td>0263-32-0945</td>
  <td>（福）松本市社会福祉協議会</td>
</tr>
<tr>
  <td>明善児童センター</td>
  <td><a href="/map/m147184.html">寿豊丘813-7（明善小敷地内）</a></td>
  <td>0263-31-5776</td>
  <td>シダックス大新東ヒューマンサービス（株）</td>
</tr>
<tr>
  <td><a href="https://workerscoop-matsumoto.jp/motomachi/">元町児童館</a><span class="external_link_text">＜外部リンク＞</span></td>
  <td>元町2-6-5</td>
  <td>0263-34-1753</td>
  <td>労働者協同組合ワーカーズコープ・センター事業団</td>
</tr>
<tr>
  <td>なんぶすくすく</td>
  <td>村井町北1-9-38</td>
  <td>0263-86-2857</td>
  <td>終了施設</td>
</tr>
<tr>
  <td>四賀放課後児童クラブ</td>
  <td>会田1001-1</td>
  <td>0263-64-3450</td>
  <td>放課後クラブ</td>
</tr>
</tbody>
</table>
</body></html>
`;

const SAMPLE_2588_HTML = `
<html><body>
<div class="date">更新日：2025年8月1日更新</div>
<table>
<thead><tr><th>施設名</th><th>住所</th><th>電話番号</th><th>指定管理者</th></tr></thead>
<tbody>
<tr>
  <td><a href="https://www.syakyo-matsumoto.or.jp/about/facilities/agatajidou.html">あがた児童センター</a></td>
  <td>県1-3-20</td>
  <td>0263-32-0945</td>
  <td>（福）松本市社会福祉協議会</td>
</tr>
<tr>
  <td>明善児童センター</td>
  <td>寿豊丘813-7(明善小敷地内)</td>
  <td>0263-31-5776</td>
  <td>シダックス大新東ヒューマンサービス（株）</td>
</tr>
<tr>
  <td><a href="https://www.syakyo-matsumoto.or.jp/about/facilities/shigatsudoi.html">四賀支所</a></td>
  <td>会田1001-1</td>
  <td>0263-64-3420</td>
  <td>（福）松本市社会福祉協議会</td>
</tr>
</tbody>
</table>
</body></html>
`;

const SAMPLE_108300_HTML = `
<html><body>
<div class="date">更新日：2026年4月1日更新</div>
<h3><a id="puraza">各こどもプラザの紹介</a></h3>
<h4>筑摩こどもプラザ</h4>
<h5>住所</h5>
<p>　松本市筑摩1丁目13番22号</p>
<p><a href="https://www.google.co.jp/maps/place/test/@36.2222043,137.9765825,19z/data=!8m2!3d36.2222043!4d137.977709">こちらをクリック</a></p>
<h5>電話</h5>
<p>　0263-29-3400（Fax：0263-29-3401）</p>
<h5>開館日時</h5>
<p>　月曜日から金曜日　午前8時30分から午後5時まで</p>
<h5>駐車場</h5>
<p>　40台</p>

<h4>小宮こどもプラザ</h4>
<h5>住所</h5>
<p>　松本市島内155番地2</p>
<p><a href="https://www.google.co.jp/maps/place/test/@36.2358181,137.9259171,19z">こちらをクリック</a></p>
<h5>電話</h5>
<p>　0263-47-8310（Faxも同）</p>
<h5>開館日時</h5>
<p>　月曜日から金曜日 午前8時30分から午後5時まで</p>
<h5>駐車場</h5>
<p>　15台（小宮保育園と共通駐車場）</p>

<h4>芳川こどもプラザ（あんさんぶる）</h4>
<h5>住所</h5>
<p>　松本市村井町南2－21－45</p>
<p><a href="https://www.google.co.jp/maps/place/test/@36.1759191,137.961206,19z/data=!8m2!3d36.1759191!4d137.9623325">こちらをクリック</a></p>
<h5>電話</h5>
<p>　0263-86-1055（Fax：0263-86-2204）</p>
<h5>開館日時</h5>
<p>　火曜日から日曜日　午前9時から午後5時まで（月曜日が祝日の場合は、翌平日が休館日）</p>
<h5>駐車場</h5>
<p>　イオンタウン松本村井駐車場</p>
<div id="section_footer"></div>
</body></html>
`;

function makeFacilityRecord(
  overrides: Partial<RawFacilityRecord> & {
    facilityNumber: string;
    name: string;
  },
): RawFacilityRecord {
  return {
    address: "松本市",
    district: "中央",
    department: "こども部",
    section: "こども育成課",
    category: "児童館・児童センター",
    phone: null,
    openDaysRaw: "月;火;水;木;金;土",
    startRaw: "12:30",
    endRaw: "19:00",
    noteRaw: "学校休業日は8時開始。",
    lng: 137.97,
    lat: 36.23,
    ...overrides,
  };
}

describe("oyako-odekake HTML parsers and area inference", () => {
  it("parses update dates, jidokan table with fallback URL, tsudoi table, and kodomo plaza HTML", () => {
    expect(parseUpdatedDateFromMatsumotoHtml(SAMPLE_2449_HTML)).toBe(
      "2026-09-10",
    );
    expect(parseUpdatedDateFromMatsumotoHtml("<div>no date</div>")).toBeNull();

    const jidokanRows = parseJidokanTableHtml(SAMPLE_2449_HTML);
    expect(jidokanRows).toHaveLength(5);
    expect(jidokanRows[0]).toMatchObject({
      name: "あがた児童センター",
      officialUrl:
        "https://www.syakyo-matsumoto.or.jp/about/facilities/agatajidou.html",
      address: "県1-3-20",
      phone: "0263-32-0945",
    });
    expect(jidokanRows[1]).toMatchObject({
      name: "明善児童センター",
      officialUrl:
        "https://www.city.matsumoto.nagano.jp/site/kosodate/2449.html",
    });

    const tsudoiRows = parseTsudoiTableHtml(SAMPLE_2588_HTML);
    expect(tsudoiRows.map((r) => r.name)).toEqual([
      "あがた児童センター",
      "明善児童センター",
      "四賀支所",
    ]);

    const plazas = parseKodomoPlazaHtml(SAMPLE_108300_HTML);
    expect(plazas).toHaveLength(3);
    expect(plazas[0]).toMatchObject({
      name: "筑摩こどもプラザ",
      lat: 36.2222043,
      lng: 137.977709,
      phone: "0263-29-3400",
      parkingText: "40台",
    });
    expect(plazas[1]).toMatchObject({
      name: "小宮こどもプラザ",
      lat: 36.2358181,
      lng: 137.9259171,
    });
    expect(plazas[2]).toMatchObject({
      name: "芳川こどもプラザ（あんさんぶる）",
      address: "松本市村井町南2-21-45",
      parkingText: "イオンタウン松本村井駐車場",
    });
  });

  it("throws on malformed HTML inputs and infers all 4 area groups", () => {
    expect(() => parseJidokanTableHtml("<div>no table</div>")).toThrow(
      /Expected <table>/,
    );
    expect(() => parseKodomoPlazaHtml("<div>no section</div>")).toThrow(
      /Could not find/,
    );
    expect(() =>
      parseKodomoPlazaHtml(
        "<div>各こどもプラザの紹介<h4>不正こどもプラザ</h4><h5>住所</h5><p>x</p></div>",
      ),
    ).toThrow(/Incomplete kodomo plaza block/);

    expect(inferOyakoAreaGroup("庄内")).toBe("central");
    expect(inferOyakoAreaGroup("本郷")).toBe("north_east");
    expect(inferOyakoAreaGroup("芳川")).toBe("south");
    expect(inferOyakoAreaGroup("神林・今井")).toBe("south");
    expect(inferOyakoAreaGroup("梓川")).toBe("west");
    expect(inferOyakoAreaGroup("未分類")).toBe("central");
  });
});

describe("buildOyakoOdekakeDataset", () => {
  const parkRecords: RawFacilityRecord[] = [
    makeFacilityRecord({
      facilityNumber: "963",
      name: "アルプス公園",
      district: "白板",
      category: "公園・緑地",
      lat: 36.2627,
      lng: 137.9551,
    }),
    makeFacilityRecord({
      facilityNumber: "961",
      name: "あがたの森公園",
      district: "第三",
      category: "公園・緑地",
      lat: 36.2309,
      lng: 137.9841,
    }),
    makeFacilityRecord({
      facilityNumber: "1031",
      name: "松本平広域公園",
      district: "今井",
      category: "公園・緑地",
      lat: 36.1758,
      lng: 137.9229,
    }),
    makeFacilityRecord({
      facilityNumber: "965",
      name: "梓川ふるさと公園",
      district: "梓川",
      category: "公園・緑地",
      lat: 36.2373,
      lng: 137.8375,
    }),
    makeFacilityRecord({
      facilityNumber: "1033",
      name: "城山公園",
      district: "城北",
      category: "公園・緑地",
      lat: 36.2482,
      lng: 137.9552,
    }),
    makeFacilityRecord({
      facilityNumber: "1103",
      name: "芳川公園",
      district: "芳川",
      category: "公園・緑地",
      lat: 36.1854,
      lng: 137.9592,
    }),
  ];

  const facilities26: RawFacilityRecord[] = [
    makeFacilityRecord({
      facilityNumber: "677",
      name: "こどもプラザ",
      district: "庄内",
      lat: 36.2221,
      lng: 137.9776,
    }),
    // Intentional stale CSV openDaysRaw="火;水;木;金;土;日" — must be ignored!
    makeFacilityRecord({
      facilityNumber: "1561",
      name: "小宮こどもプラザ",
      district: "島内",
      openDaysRaw: "火;水;木;金;土;日",
      startRaw: "8:30",
      endRaw: "17:00",
      lat: 36.2359,
      lng: 137.9256,
    }),
    // Intentional stale CSV endRaw="19:00" — must be ignored in favor of 2449.html 18:30!
    makeFacilityRecord({
      facilityNumber: "640",
      name: "あがた児童センター",
      district: "第三",
      endRaw: "19:00",
      lat: 36.2332,
      lng: 137.9823,
    }),
    makeFacilityRecord({
      facilityNumber: "642",
      name: "元町児童館",
      district: "城東",
      lat: 36.2438,
      lng: 137.9811,
    }),
  ];

  const facilities24: RawFacilityRecord[] = [
    makeFacilityRecord({
      facilityNumber: "106",
      name: "明善小学校",
      district: "寿",
      category: "小学校",
      lat: 36.1726,
      lng: 137.9916,
    }),
  ];

  it("joins official HTML with CSV coordinates, ignores stale CSV hours, excludes retired/club entries, and resolves Meizen fallback", () => {
    const csvCheck = parsePublicFacilitiesCsv(
      "施設番号,施設名,所在地,地域区分,部局名,課名,区分,電話番号,利用可能曜日,開始時間,終了時間,利用可能時間特記事項,経度,緯度\n99,テスト,松本市,中央,部,課,児童,,月,12:30,19:00,,137.97,36.23",
    );
    expect(csvCheck).toHaveLength(1);

    const dataset = buildOyakoOdekakeDataset({
      facilities24,
      facilities26,
      facilities29: parkRecords,
      plazas: parseKodomoPlazaHtml(SAMPLE_108300_HTML),
      jidokanRows: parseJidokanTableHtml(SAMPLE_2449_HTML),
      tsudoiRows: parseTsudoiTableHtml(SAMPLE_2588_HTML),
      holidays: new Map([["2026-11-23", "勤労感謝の日"]]),
      plazaUpdatedAt: "2026-04-01",
      jidokanUpdatedAt: "2026-09-10",
      generatedAt: "2026-12-02",
    });

    // 3 plazas + 3 active jidokan + 6 parks = 12 (retired なんぶすくすく & 放課後児童クラブ excluded)
    expect(dataset.count).toBe(12);
    expect(
      dataset.facilities.some((f) => f.name.includes("なんぶすくすく")),
    ).toBe(false);
    expect(
      dataset.facilities.some((f) => f.name.includes("放課後児童クラブ")),
    ).toBe(false);

    const komiya = dataset.facilities.find(
      (f) => f.id === "komiya-kodomo-plaza",
    );
    expect(komiya?.schedule.kind).toBe("structured");
    if (komiya?.schedule.kind === "structured") {
      // Stale CSV 火〜日 ignored; official 月〜金 [1,2,3,4,5] enforced
      expect(komiya.schedule.openDays).toEqual([1, 2, 3, 4, 5]);
    }

    const agata = dataset.facilities.find(
      (f) => f.id === "agata-jidokan-center",
    );
    expect(agata?.hasTsudoiNoHiroba).toBe(true);
    expect(agata?.ageSuitability.infant).toBe("available");
    expect(agata?.amenities.diaperChanging.status).toBe("unknown");
    expect(agata?.amenities.parking.status).toBe("unknown");
    expect(agata?.amenities.nursingRoom.status).toBe("available");
    if (agata?.schedule.kind === "structured") {
      // Stale CSV 19:00 ignored; official 18:30 (1110 min) enforced
      expect(agata.schedule.defaultWindow.closeMinutes).toBe(18 * 60 + 30);
    }

    const meizen = dataset.facilities.find(
      (f) => f.id === "meizen-jidokan-center",
    );
    expect(meizen).toBeDefined();
    expect(meizen?.areaGroup).toBe("south");
    expect(meizen?.lat).toBeCloseTo(36.1726, 4);

    const motomachi = dataset.facilities.find(
      (f) => f.id === "motomachi-jidokan",
    );
    expect(motomachi?.hasTsudoiNoHiroba).toBe(false);
    expect(motomachi?.ageSuitability.infant).toBe("conditional");
    expect(motomachi?.amenities.nursingRoom.status).toBe("unknown");

    const skypark = dataset.facilities.find((f) => f.id === "shinshu-skypark");
    expect(skypark?.areaGroup).toBe("south");
  });

  it("throws when required Wagmap records are missing", () => {
    expect(() =>
      buildOyakoOdekakeDataset({
        facilities24,
        facilities26,
        facilities29: [],
        plazas: parseKodomoPlazaHtml(SAMPLE_108300_HTML),
        jidokanRows: parseJidokanTableHtml(SAMPLE_2449_HTML),
        tsudoiRows: parseTsudoiTableHtml(SAMPLE_2588_HTML),
        holidays: new Map(),
        plazaUpdatedAt: null,
        jidokanUpdatedAt: null,
        generatedAt: "2026-12-02",
      }),
    ).toThrow(/Missing Wagmap opendata_29/);
  });
});
