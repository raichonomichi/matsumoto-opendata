import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  type OyakoDataset,
  type OyakoFacility,
  oyakoDatasetSchema,
} from "../src/lib/oyako-odekake-schema";
import {
  EXCLUDED_FACILITY_KEYWORDS,
  inferOyakoAreaGroup,
  JIDOKAN_SLUG_BY_NAME,
  KODOMO_PLAZA_CURATIONS,
  OFFICIAL_OYAKO_LINKS,
  PARK_CURATIONS,
} from "./oyako-odekake/curation";
import {
  parseCaoHolidaysCsv,
  parseJidokanTableHtml,
  parseKodomoPlazaHtml,
  parsePublicFacilitiesCsv,
  parseTsudoiTableHtml,
  parseUpdatedDateFromMatsumotoHtml,
  type RawFacilityRecord,
  type RawJidokanHtmlRow,
  type RawKodomoPlazaHtmlEntry,
  type RawTsudoiHtmlRow,
} from "./oyako-odekake/parsers";

const FACILITY_24_CSV_URL =
  "https://www2.wagmap.jp/matsumoto/matsumoto/opendata/map_3/CSV/opendata_24.csv";
const FACILITY_26_CSV_URL =
  "https://www2.wagmap.jp/matsumoto/matsumoto/opendata/map_3/CSV/opendata_26.csv";
const FACILITY_29_CSV_URL =
  "https://www2.wagmap.jp/matsumoto/matsumoto/opendata/map_3/CSV/opendata_29.csv";
const CAO_HOLIDAYS_CSV_URL =
  "https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv";

const OUTPUT_PATH = path.resolve("src/data/oyako-odekake.json");

function normalizeCityAddress(address: string): string {
  const clean = address.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!clean) return "松本市";
  return clean.startsWith("松本市") ? clean : `松本市${clean}`;
}

function isExcludedName(name: string): boolean {
  return EXCLUDED_FACILITY_KEYWORDS.some((kw) => name.includes(kw));
}

function sanitizeSlugFallback(name: string, idx: number): string {
  const ascii = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii ? `facility-${ascii}` : `jidokan-${idx + 1}`;
}

function buildKodomoPlazaFacilities(
  plazas: RawKodomoPlazaHtmlEntry[],
  facilities26ByNum: Map<string, RawFacilityRecord>,
  sourceUpdatedAt: string | null,
  verifiedAt: string,
): OyakoFacility[] {
  return plazas.map((plaza) => {
    const curation = KODOMO_PLAZA_CURATIONS[plaza.name];
    if (!curation) {
      throw new Error(`Missing kodomo plaza curation for "${plaza.name}"`);
    }

    const csvRecord = curation.facilityNumber
      ? facilities26ByNum.get(curation.facilityNumber)
      : undefined;
    if (curation.facilityNumber && !csvRecord) {
      throw new Error(
        `Missing Wagmap facilityNumber=${curation.facilityNumber} for "${plaza.name}"`,
      );
    }

    const district = csvRecord?.district || curation.districtFallback;
    const lat = csvRecord?.lat ?? plaza.lat;
    const lng = csvRecord?.lng ?? plaza.lng;

    return {
      id: curation.id,
      sourceRecordId: csvRecord?.facilityNumber ?? null,
      name: plaza.name,
      venueType: "indoor",
      category: "kodomo_plaza",
      categoryLabel: "こどもプラザ",
      areaGroup: inferOyakoAreaGroup(district),
      district,
      address: normalizeCityAddress(plaza.address),
      phone: plaza.phone ?? csvRecord?.phone ?? null,
      lat,
      lng,
      feeText: "無料",
      ageSuitability: {
        infant: "available",
        preschool: "available",
        elementary: "unavailable",
      },
      targetAgeSummary:
        "就学前（主に入園前）の幼児と保護者・妊娠中の方等（小学生は対象外／市外在住・里帰りも利用可）",
      reservationStatus: "registration_required",
      reservationDetail:
        "初回LINE事前登録が必要（スマホがない場合は施設用紙で登録可）。サークル利用は事前登録・予約要。定員制イベント開催中は参加者のみ利用可。",
      usageConditions: [
        "館内は土足厳禁・入館時は手洗いと手指消毒が必要",
        "館内での携帯電話・スマートフォンの使用はご遠慮ください",
        "水分補給は荷物置き場前、軽食は11:30〜13:00に職員へ相談のうえ可",
        "発熱・鼻水・咳等の症状がある場合や、通園先が感染症で休園・クラス閉鎖中は利用不可",
      ],
      hasTsudoiNoHiroba: false,
      tsudoiScheduleText: null,
      amenities: {
        diaperChanging: {
          status: "available",
          detail:
            "ベビーベッド等あり（使用済みおむつは持ち帰り／公式案内 108300.html 明記）",
        },
        nursingRoom: {
          status: "available",
          detail:
            "授乳室あり（利用時は職員へお声がけ／公式案内 108300.html 明記）",
        },
        parking: {
          status: "available",
          detail: plaza.parkingText,
        },
      },
      normalScheduleText: curation.normalScheduleText,
      closedDaysText: curation.closedDaysText,
      temporaryClosureNotice:
        "※通常開館スケジュールの参考表示です。定員制・事前申込制のイベント開催中は行事参加者のみの利用となるほか、社会情勢や感染症等による臨時休館・時間変更の可能性があるため、来館前に公式案内やLINEの混雑・行事案内をご確認ください。",
      schedule: curation.schedule,
      officialUrl: OFFICIAL_OYAKO_LINKS.kodomoPlazaGuide,
      sourceUpdatedAt,
      verifiedAt,
      recommendedRank: curation.recommendedRank,
    };
  });
}

function buildJidokanFacilities(
  jidokanRows: RawJidokanHtmlRow[],
  tsudoiRows: RawTsudoiHtmlRow[],
  facilities26: RawFacilityRecord[],
  facilities24: RawFacilityRecord[],
  sourceUpdatedAt: string | null,
  verifiedAt: string,
): OyakoFacility[] {
  const tsudoiNames = new Set(
    tsudoiRows
      .filter((row) => !isExcludedName(row.name))
      .map((row) => row.name.trim()),
  );

  const facilities26ByName = new Map(
    facilities26.map((f) => [f.name.normalize("NFKC").trim(), f]),
  );
  const meizenSchool = facilities24.find(
    (f) => f.name.normalize("NFKC").trim() === "明善小学校",
  );

  const filtered = jidokanRows.filter((row) => !isExcludedName(row.name));
  const results: OyakoFacility[] = [];

  for (let i = 0; i < filtered.length; i++) {
    const row = filtered[i];
    const normName = row.name.normalize("NFKC").trim();
    const csv26 = facilities26ByName.get(normName);
    const fallbackCsv =
      !csv26 && normName === "明善児童センター" ? meizenSchool : undefined;
    const geoSource = csv26 ?? fallbackCsv;

    if (!geoSource || geoSource.lat === null || geoSource.lng === null) {
      throw new Error(
        `Missing Wagmap coordinates for jidokan facility "${row.name}"`,
      );
    }

    const hasTsudoi = tsudoiNames.has(normName);
    const isJidokanLabel = normName.endsWith("児童館");
    const slug =
      JIDOKAN_SLUG_BY_NAME[normName] ?? sanitizeSlugFallback(normName, i);

    results.push({
      id: slug,
      sourceRecordId: csv26?.facilityNumber ?? null,
      name: row.name,
      venueType: "indoor",
      category: "jidokan_center",
      categoryLabel: isJidokanLabel ? "児童館" : "児童センター",
      areaGroup: inferOyakoAreaGroup(geoSource.district),
      district: geoSource.district,
      address: normalizeCityAddress(row.address),
      phone: row.phone ?? csv26?.phone ?? null,
      lat: geoSource.lat,
      lng: geoSource.lng,
      feeText: "無料（放課後児童健全育成事業のみ登録制・有料）",
      ageSuitability: hasTsudoi
        ? {
            infant: "available",
            preschool: "available",
            elementary: "available",
          }
        : {
            infant: "conditional",
            preschool: "available",
            elementary: "available",
          },
      targetAgeSummary: hasTsudoi
        ? "0歳〜18歳未満（つどいの広場は月〜金 9:00〜14:00に未就園児および就園中の3歳未満乳幼児と保護者対象／未就学児は保護者同伴想定）"
        : "18歳未満のすべての児童（未就学児は保護者同伴想定。つどいの広場非実施のため乳幼児専用の時間帯・設備は未確認）",
      reservationStatus: "not_required",
      reservationDetail:
        "一般利用は予約・登録不要（放課後児童健全育成事業は登録制・有料／一部行事は申込制の場合あり）",
      usageConditions: hasTsudoi
        ? [
            `指定管理者: ${row.manager}`,
            "つどいの広場（月〜金 9:00〜14:00）は登録・申込不要で授乳可・食事不可（就園中の3歳未満乳幼児も利用可）",
            "日没時間や地域性により早期帰宅指導を行う場合あり（通常開館時間目安: 登校日12:30〜18:30／休業日・土曜8:30〜18:30）",
          ]
        : [
            `指定管理者: ${row.manager}`,
            "18歳未満利用可ですが、つどいの広場は非実施（乳幼児向けの専用時間帯や授乳・おむつ替え設備は公式ページ未確認）",
            "日没時間や地域性により早期帰宅指導を行う場合あり（通常開館時間目安: 登校日12:30〜18:30／休業日・土曜8:30〜18:30）",
          ],
      hasTsudoiNoHiroba: hasTsudoi,
      tsudoiScheduleText: hasTsudoi
        ? "月〜金 9:00〜14:00（祝日・12/29〜1/3除く／無料・登録不要・授乳可・食事不可）"
        : null,
      amenities: {
        diaperChanging: { status: "unknown", detail: null },
        nursingRoom: hasTsudoi
          ? {
              status: "available",
              detail:
                "つどいの広場（月〜金 9:00〜14:00）実施案内にて授乳可と明記（専用授乳室の有無や食事不可条件あり）",
            }
          : { status: "unknown", detail: null },
        parking: { status: "unknown", detail: null },
      },
      normalScheduleText: hasTsudoi
        ? "つどいの広場 月〜金 9:00〜14:00 / 通常開館 登校日(月〜金) 12:30〜18:30・休業日・土曜 8:30〜18:30"
        : "通常開館 登校日(月〜金) 12:30〜18:30・小学校休業日・土曜 8:30〜18:30",
      closedDaysText: "日曜・祝日・年末年始（12/29〜1/3）",
      temporaryClosureNotice:
        "※通常開館スケジュールの参考表示です。学校休業日・振替休業日による開館開始時刻（8:30）の変動、行事開催や感染症・天候等による臨時休館、また日没による早期帰宅指導があるため、来館前に公式ページまたは各館へご確認ください。",
      schedule: {
        kind: "structured",
        openDays: [1, 2, 3, 4, 5, 6],
        defaultWindow: {
          openMinutes: 12 * 60 + 30,
          closeMinutes: 18 * 60 + 30,
        },
        dayWindows: {
          "6": { openMinutes: 8 * 60 + 30, closeMinutes: 18 * 60 + 30 },
        },
        tsudoiWindow: hasTsudoi
          ? {
              openDays: [1, 2, 3, 4, 5],
              window: { openMinutes: 9 * 60, closeMinutes: 14 * 60 },
            }
          : null,
        closedOnHolidays: true,
        mondayHolidayRule: "none",
        yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
      },
      officialUrl: row.officialUrl,
      sourceUpdatedAt,
      verifiedAt,
      recommendedRank: hasTsudoi ? 5 : 15,
    });
  }

  return results;
}

function buildParkFacilities(
  facilities29ByNum: Map<string, RawFacilityRecord>,
  verifiedAt: string,
): OyakoFacility[] {
  return PARK_CURATIONS.map((park) => {
    const csv = facilities29ByNum.get(park.facilityNumber);
    if (!csv || csv.lat === null || csv.lng === null) {
      throw new Error(
        `Missing Wagmap opendata_29 facilityNumber=${park.facilityNumber} for park "${park.name}"`,
      );
    }

    const district = park.districtOverride ?? csv.district;
    return {
      id: park.id,
      sourceRecordId: csv.facilityNumber,
      name: park.name,
      venueType: "outdoor",
      category: "park",
      categoryLabel: "公園",
      areaGroup: inferOyakoAreaGroup(district),
      district,
      address: normalizeCityAddress(park.addressOverride ?? csv.address),
      phone: csv.phone,
      lat: csv.lat,
      lng: csv.lng,
      feeText: park.feeText,
      ageSuitability: park.ageSuitability,
      targetAgeSummary: park.targetAgeSummary,
      reservationStatus: park.reservationStatus,
      reservationDetail: park.reservationDetail,
      usageConditions: park.usageConditions,
      hasTsudoiNoHiroba: false,
      tsudoiScheduleText: null,
      amenities: park.amenities,
      normalScheduleText: park.normalScheduleText,
      closedDaysText: park.closedDaysText,
      temporaryClosureNotice: park.temporaryClosureNotice,
      schedule: park.schedule,
      officialUrl: park.officialUrl,
      sourceUpdatedAt: park.sourceUpdatedAt,
      verifiedAt,
      recommendedRank: park.recommendedRank,
    };
  });
}

export interface BuildOyakoOdekakeDatasetInput {
  facilities24: RawFacilityRecord[];
  facilities26: RawFacilityRecord[];
  facilities29: RawFacilityRecord[];
  plazas: RawKodomoPlazaHtmlEntry[];
  jidokanRows: RawJidokanHtmlRow[];
  tsudoiRows: RawTsudoiHtmlRow[];
  holidays: Map<string, string>;
  plazaUpdatedAt: string | null;
  jidokanUpdatedAt: string | null;
  generatedAt: string;
}

/**
 * 取得済みの Wagmap 公共施設CSV・松本市子育て公式案内HTML・祝日CSVを結合し、
 * 検証済みの「松本の親子おでかけ先さがし」データセットを構築する。
 */
export function buildOyakoOdekakeDataset(
  input: BuildOyakoOdekakeDatasetInput,
): OyakoDataset {
  const facilities26ByNum = new Map(
    input.facilities26.map((f) => [f.facilityNumber, f]),
  );
  const facilities29ByNum = new Map(
    input.facilities29.map((f) => [f.facilityNumber, f]),
  );

  const plazaRecords = buildKodomoPlazaFacilities(
    input.plazas,
    facilities26ByNum,
    input.plazaUpdatedAt,
    input.generatedAt,
  );
  const jidokanRecords = buildJidokanFacilities(
    input.jidokanRows,
    input.tsudoiRows,
    input.facilities26,
    input.facilities24,
    input.jidokanUpdatedAt,
    input.generatedAt,
  );
  const parkRecords = buildParkFacilities(facilities29ByNum, input.generatedAt);

  const facilities = [...plazaRecords, ...parkRecords, ...jidokanRecords].sort(
    (a, b) => {
      if (a.recommendedRank !== b.recommendedRank) {
        return a.recommendedRank - b.recommendedRank;
      }
      return a.name.localeCompare(b.name, "ja");
    },
  );

  const holidaysRecord = Object.fromEntries(
    Array.from(input.holidays.entries()).sort(([a], [b]) => a.localeCompare(b)),
  );

  const indoorCount = facilities.filter((f) => f.venueType === "indoor").length;
  const outdoorCount = facilities.filter(
    (f) => f.venueType === "outdoor",
  ).length;
  const kodomoPlazaCount = facilities.filter(
    (f) => f.category === "kodomo_plaza",
  ).length;
  const jidokanCenterCount = facilities.filter(
    (f) => f.category === "jidokan_center",
  ).length;
  const parkCount = facilities.filter((f) => f.category === "park").length;
  const tsudoiSupportedCount = facilities.filter(
    (f) => f.hasTsudoiNoHiroba,
  ).length;

  const dataset: OyakoDataset = {
    version: "1.0",
    generatedAt: input.generatedAt,
    site: "https://modata.raichonomichi.net",
    notice:
      "本ページの開館時間表示は、松本市公式案内・各施設公式情報をもとにした通常スケジュールの参考表示です。臨時休館・行事貸切・学校休業日の変動・冬季閉鎖等があるため、当日の開館を保証するものではありません。お出かけ前に必ず各施設の公式ページをご確認ください。",
    holidays: holidaysRecord,
    officialLinks: { ...OFFICIAL_OYAKO_LINKS },
    sources: {
      facilities: {
        name: "松本市 公共施設データ（松本デジタルまっぷ）",
        sourceUrl: "https://www2.wagmap.jp/matsumoto/OpenData",
        license: "CC BY 4.0",
        attribution:
          "松本市 DX推進本部「公共施設データ」（松本デジタルまっぷ公開 / クリエイティブ・コモンズ・ライセンス 表示 4.0 国際）",
      },
      kosodateOfficial: {
        name: "松本市 子育て施設・公園公式案内（こどもプラザ・児童館・児童センター・つどいの広場・都市公園）",
        sourceUrl: OFFICIAL_OYAKO_LINKS.kosodateSpaces,
        license: "その他",
        attribution:
          "松本市公式サイト／社会福祉法人松本市社会福祉協議会／労働者協同組合ワーカーズコープ・センター事業団／株式会社TOYBOX",
      },
      holidays: {
        name: "国民の祝日（内閣府 CSV）",
        sourceUrl: CAO_HOLIDAYS_CSV_URL,
        license: "政府標準利用規約2.0",
        attribution: "内閣府「国民の祝日について（syukujitsu.csv）」",
      },
    },
    counts: {
      total: facilities.length,
      indoor: indoorCount,
      outdoor: outdoorCount,
      kodomoPlaza: kodomoPlazaCount,
      jidokanCenter: jidokanCenterCount,
      park: parkCount,
      tsudoiSupported: tsudoiSupportedCount,
    },
    count: facilities.length,
    facilities,
  };

  return oyakoDatasetSchema.parse(dataset);
}

async function fetchBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return res.arrayBuffer();
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return res.text();
}

export async function runOyakoOdekakePipeline(): Promise<void> {
  console.log(
    "Fetching Wagmap facility CSVs, Matsumoto Kosodate official HTML pages, and CAO Holidays...",
  );

  const [buf24, buf26, buf29, holidaysBuf, plazaHtml, jidokanHtml, tsudoiHtml] =
    await Promise.all([
      fetchBuffer(FACILITY_24_CSV_URL),
      fetchBuffer(FACILITY_26_CSV_URL),
      fetchBuffer(FACILITY_29_CSV_URL),
      fetchBuffer(CAO_HOLIDAYS_CSV_URL),
      fetchText(OFFICIAL_OYAKO_LINKS.kodomoPlazaGuide),
      fetchText(OFFICIAL_OYAKO_LINKS.jidokanList),
      fetchText(OFFICIAL_OYAKO_LINKS.tsudoiList),
    ]);

  const facilities24 = parsePublicFacilitiesCsv(buf24);
  const facilities26 = parsePublicFacilitiesCsv(buf26);
  const facilities29 = parsePublicFacilitiesCsv(buf29);
  const holidays = parseCaoHolidaysCsv(holidaysBuf, 2026, 2027);
  const plazas = parseKodomoPlazaHtml(plazaHtml);
  const jidokanRows = parseJidokanTableHtml(
    jidokanHtml,
    OFFICIAL_OYAKO_LINKS.jidokanList,
  );
  const tsudoiRows = parseTsudoiTableHtml(
    tsudoiHtml,
    OFFICIAL_OYAKO_LINKS.tsudoiList,
  );
  const generatedAt = new Date().toISOString().slice(0, 10);

  const dataset = buildOyakoOdekakeDataset({
    facilities24,
    facilities26,
    facilities29,
    plazas,
    jidokanRows,
    tsudoiRows,
    holidays,
    plazaUpdatedAt: parseUpdatedDateFromMatsumotoHtml(plazaHtml),
    jidokanUpdatedAt: parseUpdatedDateFromMatsumotoHtml(jidokanHtml),
    generatedAt,
  });

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(
    OUTPUT_PATH,
    `${JSON.stringify(dataset, null, 2)}\n`,
    "utf-8",
  );

  console.log(
    `Generated ${path.relative(process.cwd(), OUTPUT_PATH)} (${dataset.count} facilities: indoor=${dataset.counts.indoor}, outdoor=${dataset.counts.outdoor})`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  await runOyakoOdekakePipeline();
}
