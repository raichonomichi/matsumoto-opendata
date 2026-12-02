import {
  type AreaCompareDataset,
  areaCompareDatasetSchema,
  type DistrictBusStop,
  type DistrictFacilities,
  type DistrictRecord,
  type DistrictStation,
  type FacilitySummary,
} from "../../src/lib/area-compare-schema";
import { decodeCsvBuffer, parseCsvRows } from "../csv";
import {
  BUS_STOP_DISTRICT_OVERRIDES,
  COMPARISON_PRESETS,
  COVERAGE_NOTES,
  DISTRICT_SPECS,
  MIGRATION_PORTAL_AREAS,
  OFFICIAL_AREA_COMPARE_LINKS,
  SMALL_AREA_TO_DISTRICT,
  STATION_BOUNDARY_NOTES,
  STATION_DISTRICT_OVERRIDES,
} from "./curation";

export interface ParsedChokaiDistrictSummary {
  districtName: string;
  households: number;
  male: number;
  female: number;
  total: number;
  chokaiCount: number;
  chokaiNames: string[];
}

export interface ParsedChokaiPopulationResult {
  ym: string;
  asOfDate: string;
  byDistrict: Map<string, ParsedChokaiDistrictSummary>;
}

export interface ParsedDistrictAgeSummary {
  districtName: string;
  youth0to14: number;
  working15to64: number;
  elderly65Plus: number;
  total: number;
}

export interface ParsedDistrictAreaResult {
  asOfYear: number;
  centralCombinedKm2: number;
  kotobukiCombinedKm2: number;
  areaByDistrictName: Map<string, number>;
}

export interface ParsedWagmapFacilityPoint {
  facilityNumber: string;
  name: string;
  address: string;
  district: string;
  category: string;
  hoursSummary: string | null;
  lat: number | null;
  lng: number | null;
  excludeFromSpatialLookup: boolean;
}

export type Ring = readonly (readonly [number, number])[];
export type PolygonRings = readonly Ring[];

export interface SmallAreaPolygon {
  keyCode: string;
  name: string;
  bbox: readonly [number, number, number, number];
  polygons: readonly PolygonRings[];
}

export interface RawGtfsInputs {
  feedId: "guruttomatsumotobus1" | "guruttomatsumotobus2";
  feedInfoCsv: string;
  routesCsv: string;
  stopsCsv: string;
  tripsCsv: string;
  stopTimesCsv: string;
}

export interface ParsedGtfsStopsForDistricts {
  validFrom: string;
  validUntil: string;
  mappedStopCount: number;
  outsideCityStopCount: number;
  byDistrict: Map<
    string,
    {
      busStops: DistrictBusStop[];
      busRoutes: string[];
    }
  >;
}

function parseNonNegativeInt(raw: string, fieldName: string): number {
  const normalized = raw.normalize("NFKC").replace(/,/g, "").trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`Invalid integer for ${fieldName}: ${JSON.stringify(raw)}`);
  }
  return Number.parseInt(normalized, 10);
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * LinkData「地区町会別人口・世帯数」TSV をパースし、35地区ごとに集計する。
 */
export function parseDistrictChokaiPopulationTsv(
  tsvText: string,
): ParsedChokaiPopulationResult {
  const lines = tsvText.replace(/^\uFEFF/, "").split(/\r?\n/);
  let ymFromMeta: string | null = null;
  const byDistrict = new Map<string, ParsedChokaiDistrictSummary>();

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) continue;

    if (line.startsWith("#")) {
      const parts = line.split("\t").map((p) => p.trim());
      if (parts[0] === "#file_name" && parts[1]) {
        const m = /chikuchoukaibetsu_(\d{4})(\d{2})/i.exec(parts[1]);
        if (m) {
          ymFromMeta = `${m[1]}-${m[2]}`;
        }
      }
      continue;
    }

    const cols = line.split("\t");
    if (cols.length < 7) {
      throw new Error(
        `Expected 7 columns in chikuchoukaibetsu TSV, got ${cols.length}: ${line}`,
      );
    }

    const districtName = normalizeText(cols[1] ?? "");
    const chokaiName = (cols[2] ?? "").replace(/\u3000/g, "").trim();
    const households = parseNonNegativeInt(cols[3] ?? "", "世帯数");
    const male = parseNonNegativeInt(cols[4] ?? "", "男");
    const female = parseNonNegativeInt(cols[5] ?? "", "女");
    const total = parseNonNegativeInt(cols[6] ?? "", "計");

    if (male + female !== total) {
      throw new Error(
        `Population sum mismatch in ${districtName} ${chokaiName}: ${male}+${female} !== ${total}`,
      );
    }

    const existing = byDistrict.get(districtName);
    if (existing) {
      existing.households += households;
      existing.male += male;
      existing.female += female;
      existing.total += total;
      existing.chokaiCount += 1;
      existing.chokaiNames.push(chokaiName);
    } else {
      byDistrict.set(districtName, {
        districtName,
        households,
        male,
        female,
        total,
        chokaiCount: 1,
        chokaiNames: [chokaiName],
      });
    }
  }

  if (!ymFromMeta) {
    throw new Error("Could not determine YYYY-MM from #file_name metadata");
  }

  return {
    ym: ymFromMeta,
    asOfDate: `${ymFromMeta}-01`,
    byDistrict,
  };
}

/**
 * LinkData「地区別年齢別人口」TSV をパースし、35地区ごとの年齢3区分人口を算出する。
 */
export function parseDistrictAgePopulationTsv(
  tsvText: string,
): Map<string, ParsedDistrictAgeSummary> {
  const lines = tsvText.replace(/^\uFEFF/, "").split(/\r?\n/);
  let propertyCols: string[] | null = null;
  const byDistrict = new Map<string, ParsedDistrictAgeSummary>();

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) continue;

    if (line.startsWith("#")) {
      const parts = line.split("\t").map((p) => p.trim());
      if (parts[0] === "#property") {
        propertyCols = parts.slice(1);
      }
      continue;
    }

    if (!propertyCols || propertyCols.length < 3) {
      throw new Error("Missing #property header in district age TSV");
    }

    const cols = line.split("\t");
    const districtName = normalizeText(cols[1] ?? "");
    if (!districtName) {
      throw new Error(`Missing district name in row: ${line}`);
    }

    let youth0to14 = 0;
    let working15to64 = 0;
    let elderly65Plus = 0;

    for (let i = 1; i < propertyCols.length; i++) {
      const label = (propertyCols[i] ?? "").normalize("NFKC").trim();
      const valStr = cols[i + 1] ?? "";
      const ageMatch = /^(\d+)歳(?:以上)?(?:男|女)$/.exec(label);
      if (!ageMatch) {
        throw new Error(`Unexpected age column label: ${label}`);
      }
      const age = Number.parseInt(ageMatch[1] ?? "", 10);
      const count = parseNonNegativeInt(valStr, `${districtName}:${label}`);

      if (age <= 14) {
        youth0to14 += count;
      } else if (age <= 64) {
        working15to64 += count;
      } else {
        elderly65Plus += count;
      }
    }

    byDistrict.set(districtName, {
      districtName,
      youth0to14,
      working15to64,
      elderly65Plus,
      total: youth0to14 + working15to64 + elderly65Plus,
    });
  }

  return byDistrict;
}

const KOTOBUKI_COMBINED_DISTRICTS = new Set(["寿", "寿台", "松原"]);

/**
 * LinkData「地区別面積・人口及び世帯数」TSV から最新年次の地区別面積と合算対象面積を抽出する。
 */
export function parseDistrictAreaTsv(
  tsvText: string,
): ParsedDistrictAreaResult {
  const lines = tsvText.replace(/^\uFEFF/, "").split(/\r?\n/);
  interface AreaRow {
    rawDistrict: string;
    year: number;
    areaKm2: number;
  }
  const rows: AreaRow[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith("#")) continue;

    const cols = line.split("\t");
    if (cols.length < 4) continue;
    const rawDistrict = normalizeText(cols[1] ?? "");
    const yearCode = (cols[2] ?? "").trim();
    const yearMatch = /^(\d{4})/.exec(yearCode);
    const areaVal = Number.parseFloat((cols[3] ?? "").trim());
    if (!rawDistrict || !yearMatch || !Number.isFinite(areaVal)) continue;

    rows.push({
      rawDistrict,
      year: Number.parseInt(yearMatch[1] ?? "", 10),
      areaKm2: areaVal,
    });
  }

  if (rows.length === 0) {
    throw new Error("No valid rows found in menseki_jinkousetai TSV");
  }

  const latestYear = Math.max(...rows.map((r) => r.year));
  let centralCombinedKm2 = 0;
  let kotobukiCombinedKm2 = 0;
  const areaByDistrictName = new Map<string, number>();

  for (const row of rows) {
    if (row.year !== latestYear) continue;
    if (row.rawDistrict === "本庁管内") {
      centralCombinedKm2 = row.areaKm2;
      continue;
    }
    const cleanName = row.rawDistrict.replace(/地区$/, "");
    if (KOTOBUKI_COMBINED_DISTRICTS.has(cleanName)) {
      // 寿・寿台・松原の3地区は分立後も旧寿地区の合算面積（9.47 km²）がそのまま計上されているため個別値から除外
      kotobukiCombinedKm2 = row.areaKm2;
      continue;
    }
    areaByDistrictName.set(cleanName, row.areaKm2);
  }

  if (centralCombinedKm2 <= 0) {
    throw new Error(`Missing 本庁管内 area for year ${latestYear}`);
  }

  return {
    asOfYear: latestYear,
    centralCombinedKm2,
    kotobukiCombinedKm2,
    areaByDistrictName,
  };
}

function formatFacilityHours(
  openDaysRaw: string,
  startRaw: string,
  endRaw: string,
): string | null {
  const days = normalizeText(openDaysRaw).replace(/;/g, "・");
  const start = normalizeText(startRaw);
  const end = normalizeText(endRaw);
  const timeRange = start && end ? `${start}〜${end}` : start || end || "";
  if (!days && !timeRange) return null;
  if (days && timeRange) return `${days} ${timeRange}`;
  return days || timeRange;
}

/**
 * 松本デジタルまっぷ「公共施設データ」CSV 6レイヤーをパースし、重複排除・地域区分正規化する。
 */
export function parseWagmapFacilities(
  inputs: readonly (string | ArrayBuffer | Uint8Array)[],
): ParsedWagmapFacilityPoint[] {
  const byNumber = new Map<string, ParsedWagmapFacilityPoint>();

  for (const input of inputs) {
    const text = typeof input === "string" ? input : decodeCsvBuffer(input);
    const rows = parseCsvRows(text);
    for (const row of rows) {
      const facilityNumber = (row.施設番号 ?? "").normalize("NFKC").trim();
      const name = normalizeText(row.施設名 ?? "");
      if (!facilityNumber || !name) continue;
      if (byNumber.has(facilityNumber)) continue;

      const rawDistrict = normalizeText(row.地域区分 ?? "");
      if (!rawDistrict) continue;
      // 町会一覧（令和5年4月1日現在）に基づき「征矢野」は鎌田地区へ正規化
      const district = rawDistrict === "征矢野" ? "鎌田" : rawDistrict;
      const address = normalizeText(row.所在地 ?? "");
      const category = normalizeText(row.区分 ?? "");
      const lngVal = Number.parseFloat((row.経度 ?? "").normalize("NFKC"));
      const latVal = Number.parseFloat((row.緯度 ?? "").normalize("NFKC"));
      const lat = Number.isFinite(latVal) ? latVal : null;
      const lng = Number.isFinite(lngVal) ? lngVal : null;

      // 「第２７分団（取出）」は所在地が四賀（取手）だが元CSV座標が中心部にあるため空間照合点から除外
      const excludeFromSpatialLookup =
        district === "四賀" &&
        address.includes("取手") &&
        lng !== null &&
        lat !== null &&
        lat < 36.26;

      byNumber.set(facilityNumber, {
        facilityNumber,
        name,
        address: address || "松本市",
        district,
        category,
        hoursSummary: formatFacilityHours(
          row.利用可能曜日 ?? "",
          row.開始時間 ?? "",
          row.終了時間 ?? "",
        ),
        lat,
        lng,
        excludeFromSpatialLookup,
      });
    }
  }

  return Array.from(byNumber.values());
}

/**
 * LinkData「公共施設データ（rdf1s9911i）」TSV から、座標未設定等のため Wagmap CSV に未収録の公民館を補完する。
 */
export function parseLinkDataKominkanSupplements(
  tsvText: string,
  existingFacilities: readonly ParsedWagmapFacilityPoint[],
): ParsedWagmapFacilityPoint[] {
  const existingKeys = new Set(
    existingFacilities
      .filter((f) => f.category === "公民館")
      .map((f) => `${f.district}:${f.name}`),
  );
  const kominkanDistricts = new Set(
    existingFacilities
      .filter((f) => f.category === "公民館")
      .map((f) => f.district),
  );

  const lines = tsvText.replace(/^\uFEFF/, "").split(/\r?\n/);
  const supplements: ParsedWagmapFacilityPoint[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith("#")) continue;
    const cols = line.split("\t");
    if (cols.length < 13) continue;

    const facilityNumber = normalizeText(cols[1] ?? "");
    const name = normalizeText(cols[2] ?? "");
    const address = normalizeText(cols[3] ?? "");
    const district = normalizeText(cols[4] ?? "");
    const category = normalizeText(cols[8] ?? "");
    if (category !== "公民館" || !name || !district) continue;
    if (kominkanDistricts.has(district)) continue;
    if (existingKeys.has(`${district}:${name}`)) continue;

    existingKeys.add(`${district}:${name}`);
    kominkanDistricts.add(district);

    supplements.push({
      facilityNumber: facilityNumber || `linkdata-${district}-${name}`,
      name,
      address: address || "松本市",
      district,
      category,
      hoursSummary: formatFacilityHours(
        cols[10] ?? "",
        cols[11] ?? "",
        cols[12] ?? "",
      ),
      lat: null,
      lng: null,
      excludeFromSpatialLookup: true,
    });
  }

  return supplements;
}

/**
 * 「小学校」「中学校」レイヤに含まれる実習地・旧校舎・分校など、
 * 現在開校している独立した市立小中学校ではない付帯施設・旧施設を除外する。
 */
export function isOperatingMunicipalSchool(facilityName: string): boolean {
  const normalized = normalizeText(facilityName);
  if (!normalized) return false;
  if (normalized.startsWith("旧")) return false;
  if (normalized.includes("実習地")) return false;
  if (normalized.endsWith("分校")) return false;
  return true;
}

/**
 * 地区別施設リスト・件数を生成する。
 */
export function buildDistrictFacilitiesMap(
  facilities: readonly ParsedWagmapFacilityPoint[],
): Map<string, DistrictFacilities> {
  const grouped = new Map<string, ParsedWagmapFacilityPoint[]>();
  for (const f of facilities) {
    const list = grouped.get(f.district) ?? [];
    list.push(f);
    grouped.set(f.district, list);
  }

  const toSummary = (f: ParsedWagmapFacilityPoint): FacilitySummary => ({
    name: f.name,
    category: f.category,
    address: f.address,
    hoursSummary: f.hoursSummary,
  });

  const sortByName = (
    a: ParsedWagmapFacilityPoint,
    b: ParsedWagmapFacilityPoint,
  ) => a.name.localeCompare(b.name, "ja");

  const result = new Map<string, DistrictFacilities>();
  for (const spec of DISTRICT_SPECS) {
    const list = grouped.get(spec.name) ?? [];
    const libraries = list
      .filter((f) => f.category === "図書館")
      .sort(sortByName);
    const kominkan = list
      .filter((f) => f.category === "公民館")
      .sort(sortByName);
    const welfarePlazas = list
      .filter((f) => f.category === "福祉ひろば")
      .sort(sortByName);
    const branchOffices = list
      .filter((f) => f.category === "市庁舎・支所・出張所")
      .sort(sortByName);
    const elementarySchools = list
      .filter(
        (f) => f.category === "小学校" && isOperatingMunicipalSchool(f.name),
      )
      .sort(sortByName);
    const juniorHighSchools = list
      .filter(
        (f) => f.category === "中学校" && isOperatingMunicipalSchool(f.name),
      )
      .sort(sortByName);
    const childCenters = list
      .filter((f) => f.category === "児童館・児童センター")
      .sort(sortByName);
    const culturalMuseums = list
      .filter((f) => f.category === "博物館" || f.category === "文化")
      .sort(sortByName);
    const sportsFacilities = list
      .filter((f) => f.category === "体育・スポーツ")
      .sort(sortByName);
    const parks = list
      .filter((f) => f.category === "公園・緑地" || f.category === "農村公園")
      .sort(sortByName);

    const schools = [...elementarySchools, ...juniorHighSchools];
    const culturalSports = [
      ...culturalMuseums,
      ...sportsFacilities,
      ...childCenters,
    ];

    result.set(spec.name, {
      counts: {
        libraries: libraries.length,
        kominkan: kominkan.length,
        welfarePlazas: welfarePlazas.length,
        branchOffices: branchOffices.length,
        elementarySchools: elementarySchools.length,
        juniorHighSchools: juniorHighSchools.length,
        childCenters: childCenters.length,
        culturalMuseums: culturalMuseums.length,
        sportsFacilities: sportsFacilities.length,
        parks: parks.length,
      },
      items: {
        libraries: libraries.map(toSummary),
        kominkan: kominkan.map(toSummary),
        welfarePlazas: welfarePlazas.map(toSummary),
        branchOffices: branchOffices.map(toSummary),
        schools: schools.map(toSummary),
        culturalSports: culturalSports.map(toSummary),
        parksSample: parks.slice(0, 8).map((p) => p.name),
      },
    });
  }

  return result;
}

interface TopoJsonArcsDoc {
  transform?: {
    translate: [number, number];
    scale: [number, number];
  };
  arcs: number[][][];
  objects: {
    town: {
      geometries: {
        type: "Polygon" | "MultiPolygon";
        arcs: number[][] | number[][][];
        properties: {
          KEY_CODE?: string;
          S_NAME?: string | null;
        };
      }[];
    };
  };
}

/**
 * 国勢調査小地域 TopoJSON をポリゴン配列へデコードする。
 */
export function decodeMatsumotoSmallAreasTopoJson(
  topoJsonText: string,
): SmallAreaPolygon[] {
  const doc = JSON.parse(topoJsonText) as TopoJsonArcsDoc;
  const transform = doc.transform;

  const decodeArc = (arcIndex: number): [number, number][] => {
    const reversed = arcIndex < 0;
    const rawArc = doc.arcs[reversed ? ~arcIndex : arcIndex];
    if (!rawArc) {
      throw new Error(`Invalid TopoJSON arc index: ${arcIndex}`);
    }
    const pts: [number, number][] = [];
    let x = 0;
    let y = 0;
    for (const pair of rawArc) {
      const px = pair[0] ?? 0;
      const py = pair[1] ?? 0;
      if (transform) {
        x += px;
        y += py;
        pts.push([
          x * transform.scale[0] + transform.translate[0],
          y * transform.scale[1] + transform.translate[1],
        ]);
      } else {
        pts.push([px, py]);
      }
    }
    if (reversed) {
      pts.reverse();
    }
    return pts;
  };

  const decodeRings = (ringArcIndices: number[][]): Ring[] =>
    ringArcIndices.map((ringArcs) => {
      const merged: [number, number][] = [];
      for (const idx of ringArcs) {
        const pts = decodeArc(idx);
        merged.push(...(merged.length > 0 ? pts.slice(1) : pts));
      }
      return merged;
    });

  const smallAreas: SmallAreaPolygon[] = [];
  for (const geom of doc.objects.town.geometries) {
    const keyCode = geom.properties.KEY_CODE ?? "";
    const name = (geom.properties.S_NAME ?? "").trim();
    if (!keyCode || !name) continue;

    const polygons: PolygonRings[] =
      geom.type === "Polygon"
        ? [decodeRings(geom.arcs as number[][])]
        : (geom.arcs as number[][][]).map((polyArcs) => decodeRings(polyArcs));

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const poly of polygons) {
      for (const ring of poly) {
        for (const [lng, lat] of ring) {
          if (lng < minX) minX = lng;
          if (lat < minY) minY = lat;
          if (lng > maxX) maxX = lng;
          if (lat > maxY) maxY = lat;
        }
      }
    }

    smallAreas.push({
      keyCode,
      name,
      bbox: [minX, minY, maxX, maxY],
      polygons,
    });
  }

  return smallAreas;
}

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]?.[0] ?? 0;
    const yi = ring[i]?.[1] ?? 0;
    const xj = ring[j]?.[0] ?? 0;
    const yj = ring[j]?.[1] ?? 0;
    const intersects =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-18) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng: number, lat: number, poly: PolygonRings): boolean {
  const outer = poly[0];
  if (!outer || !pointInRing(lng, lat, outer)) return false;
  for (let i = 1; i < poly.length; i++) {
    const hole = poly[i];
    if (hole && pointInRing(lng, lat, hole)) return false;
  }
  return true;
}

/**
 * 緯度経度が含まれる松本市の国勢調査小地域ポリゴンを返す（市外の場合は null）。
 */
export function findContainingSmallArea(
  lng: number,
  lat: number,
  smallAreas: readonly SmallAreaPolygon[],
): SmallAreaPolygon | null {
  for (const area of smallAreas) {
    const [minX, minY, maxX, maxY] = area.bbox;
    if (lng < minX || lng > maxX || lat < minY || lat > maxY) continue;
    for (const poly of area.polygons) {
      if (pointInPolygon(lng, lat, poly)) {
        return area;
      }
    }
  }
  return null;
}

function squaredDist(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = lat1 - lat2;
  const dLng = (lng1 - lng2) * Math.cos((lat1 * Math.PI) / 180);
  return dLat * dLat + dLng * dLng;
}

export interface SpatialDistrictResolver {
  resolvePoint(
    lng: number,
    lat: number,
    label: string,
    explicitOverrides?: Record<string, string>,
  ): string | null;
}

/**
 * 小地域ポリゴンと公共施設座標を組み合わせて、市内の任意座標を35地区へ対応付ける。
 */
export function createSpatialDistrictResolver(
  smallAreas: readonly SmallAreaPolygon[],
  facilities: readonly ParsedWagmapFacilityPoint[],
): SpatialDistrictResolver {
  const distSetBySmallAreaKey = new Map<string, Set<string>>();
  const spatialFacilities: { lat: number; lng: number; district: string }[] =
    [];

  for (const f of facilities) {
    if (f.excludeFromSpatialLookup || f.lat === null || f.lng === null) {
      continue;
    }
    spatialFacilities.push({ lat: f.lat, lng: f.lng, district: f.district });
    const sa = findContainingSmallArea(f.lng, f.lat, smallAreas);
    if (sa) {
      const set = distSetBySmallAreaKey.get(sa.keyCode) ?? new Set<string>();
      set.add(f.district);
      distSetBySmallAreaKey.set(sa.keyCode, set);
    }
  }

  return {
    resolvePoint(
      lng: number,
      lat: number,
      label: string,
      explicitOverrides?: Record<string, string>,
    ): string | null {
      const sa = findContainingSmallArea(lng, lat, smallAreas);
      if (!sa) {
        return null;
      }

      const override = explicitOverrides?.[label];
      if (override) {
        return override;
      }

      const mappedByName = SMALL_AREA_TO_DISTRICT[sa.name];
      if (mappedByName) {
        return mappedByName;
      }

      const candidates = distSetBySmallAreaKey.get(sa.keyCode);
      if (candidates && candidates.size === 1) {
        return Array.from(candidates)[0] ?? null;
      }

      // 複数地区に跨る小地域内の場合は候補地区（または全施設）から最近傍施設の地区を採用
      const pool =
        candidates && candidates.size > 1
          ? spatialFacilities.filter((f) => candidates.has(f.district))
          : spatialFacilities;

      let bestDistrict: string | null = null;
      let bestDist = Infinity;
      for (const f of pool) {
        const d = squaredDist(lat, lng, f.lat, f.lng);
        if (d < bestDist) {
          bestDist = d;
          bestDistrict = f.district;
        }
      }
      return bestDistrict;
    },
  };
}

interface RawStationGeoJson {
  features: {
    geometry: {
      type: string;
      coordinates: unknown;
    };
    properties: {
      N02_003?: string;
      N02_004?: string;
      N02_005?: string;
    };
  }[];
}

function extractFeaturePoints(coords: unknown, out: [number, number][]): void {
  if (!Array.isArray(coords) || coords.length === 0) return;
  if (typeof coords[0] === "number" && typeof coords[1] === "number") {
    out.push([coords[0], coords[1]]);
    return;
  }
  for (const child of coords) {
    extractFeaturePoints(child, out);
  }
}

/**
 * 国土数値情報 N02 鉄道駅 GeoJSON から松本市内の駅を抽出し、35地区へ対応付ける。
 */
export function parseRailwayStationsGeoJson(
  geoJsonText: string,
  resolver: SpatialDistrictResolver,
): Map<string, DistrictStation[]> {
  const gj = JSON.parse(geoJsonText) as RawStationGeoJson;
  const stationAgg = new Map<
    string,
    {
      name: string;
      district: string;
      lines: Set<string>;
      operators: Set<string>;
    }
  >();

  for (const feature of gj.features) {
    const name = (feature.properties.N02_005 ?? "").trim();
    const line = (feature.properties.N02_003 ?? "").trim();
    const operator = (feature.properties.N02_004 ?? "").trim();
    if (!name || !line || !operator) continue;

    const pts: [number, number][] = [];
    extractFeaturePoints(feature.geometry.coordinates, pts);
    if (pts.length === 0) continue;

    const lng = pts.reduce((sum, p) => sum + p[0], 0) / pts.length;
    const lat = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;

    const district = resolver.resolvePoint(
      lng,
      lat,
      name,
      STATION_DISTRICT_OVERRIDES,
    );
    if (!district) continue;

    const existing = stationAgg.get(name);
    if (existing) {
      existing.lines.add(line);
      existing.operators.add(operator);
    } else {
      stationAgg.set(name, {
        name,
        district,
        lines: new Set([line]),
        operators: new Set([operator]),
      });
    }
  }

  const byDistrict = new Map<string, DistrictStation[]>();
  for (const station of stationAgg.values()) {
    const list = byDistrict.get(station.district) ?? [];
    list.push({
      name: station.name,
      lines: Array.from(station.lines).sort((a, b) => a.localeCompare(b, "ja")),
      operators: Array.from(station.operators).sort((a, b) =>
        a.localeCompare(b, "ja"),
      ),
      boundaryNote: STATION_BOUNDARY_NOTES[station.name] ?? null,
    });
    byDistrict.set(station.district, list);
  }

  for (const list of byDistrict.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }

  return byDistrict;
}

function normalizeGtfsDate(raw: string | undefined): string {
  const clean = (raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  if (/^\d{8}$/.test(clean)) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  }
  throw new Error(`Invalid GTFS date: ${JSON.stringify(raw)}`);
}

/**
 * GTFS-JP 2フィードから松本市内のバス停・乗り入れ系統を35地区ごとに集計する。
 */
export function parseGtfsBusStopsForDistricts(
  feeds: readonly RawGtfsInputs[],
  resolver: SpatialDistrictResolver,
): ParsedGtfsStopsForDistricts {
  const validFromList: string[] = [];
  const validUntilList: string[] = [];

  const stopAgg = new Map<
    string,
    {
      name: string;
      latSum: number;
      lngSum: number;
      coordCount: number;
      routes: Set<string>;
    }
  >();

  for (const feed of feeds) {
    const feedInfoRows = parseCsvRows(feed.feedInfoCsv);
    const info = feedInfoRows[0];
    if (!info) {
      throw new Error(`Missing feed_info row in ${feed.feedId}`);
    }
    validFromList.push(normalizeGtfsDate(info.feed_start_date));
    validUntilList.push(normalizeGtfsDate(info.feed_end_date));

    const routeNameById = new Map<string, string>();
    for (const r of parseCsvRows(feed.routesCsv)) {
      const id = (r.route_id ?? "").trim();
      const name = normalizeText(r.route_short_name || r.route_long_name || "");
      if (id && name) routeNameById.set(id, name);
    }

    const tripRouteById = new Map<string, string>();
    for (const t of parseCsvRows(feed.tripsCsv)) {
      const tripId = (t.trip_id ?? "").trim();
      const routeId = (t.route_id ?? "").trim();
      if (tripId && routeId) tripRouteById.set(tripId, routeId);
    }

    const stopMetaById = new Map<
      string,
      { name: string; lat: number; lng: number }
    >();
    for (const s of parseCsvRows(feed.stopsCsv)) {
      const stopId = (s.stop_id ?? "").trim();
      const name = normalizeText(s.stop_name ?? "");
      const lat = Number.parseFloat(s.stop_lat ?? "");
      const lng = Number.parseFloat(s.stop_lon ?? "");
      if (!stopId || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        continue;
      }
      stopMetaById.set(stopId, { name, lat, lng });

      const agg = stopAgg.get(name) ?? {
        name,
        latSum: 0,
        lngSum: 0,
        coordCount: 0,
        routes: new Set<string>(),
      };
      agg.latSum += lat;
      agg.lngSum += lng;
      agg.coordCount += 1;
      stopAgg.set(name, agg);
    }

    for (const st of parseCsvRows(feed.stopTimesCsv)) {
      const tripId = (st.trip_id ?? "").trim();
      const stopId = (st.stop_id ?? "").trim();
      const routeId = tripRouteById.get(tripId);
      const routeName = routeId ? routeNameById.get(routeId) : undefined;
      const stopMeta = stopMetaById.get(stopId);
      if (!routeName || !stopMeta) continue;
      const agg = stopAgg.get(stopMeta.name);
      if (agg) {
        agg.routes.add(routeName);
      }
    }
  }

  let mappedStopCount = 0;
  let outsideCityStopCount = 0;
  const stopsByDistrict = new Map<string, DistrictBusStop[]>();
  const routesByDistrict = new Map<string, Set<string>>();

  for (const agg of stopAgg.values()) {
    const lat = agg.latSum / agg.coordCount;
    const lng = agg.lngSum / agg.coordCount;
    const district = resolver.resolvePoint(
      lng,
      lat,
      agg.name,
      BUS_STOP_DISTRICT_OVERRIDES,
    );
    if (!district) {
      outsideCityStopCount += 1;
      continue;
    }

    mappedStopCount += 1;
    const routes = Array.from(agg.routes).sort((a, b) =>
      a.localeCompare(b, "ja"),
    );

    const list = stopsByDistrict.get(district) ?? [];
    list.push({
      name: agg.name,
      routeCount: routes.length,
      routes,
    });
    stopsByDistrict.set(district, list);

    const dRoutes = routesByDistrict.get(district) ?? new Set<string>();
    for (const r of routes) dRoutes.add(r);
    routesByDistrict.set(district, dRoutes);
  }

  const byDistrict = new Map<
    string,
    { busStops: DistrictBusStop[]; busRoutes: string[] }
  >();
  for (const spec of DISTRICT_SPECS) {
    const busStops = (stopsByDistrict.get(spec.name) ?? []).sort((a, b) => {
      if (b.routeCount !== a.routeCount) {
        return b.routeCount - a.routeCount;
      }
      return a.name.localeCompare(b.name, "ja");
    });
    const busRoutes = Array.from(
      routesByDistrict.get(spec.name) ?? new Set<string>(),
    ).sort((a, b) => a.localeCompare(b, "ja"));
    byDistrict.set(spec.name, { busStops, busRoutes });
  }

  validFromList.sort();
  validUntilList.sort();

  return {
    validFrom: validFromList[0] ?? "2026-08-01",
    validUntil: validUntilList[validUntilList.length - 1] ?? "2028-03-31",
    mappedStopCount,
    outsideCityStopCount,
    byDistrict,
  };
}

export interface BuildAreaCompareDatasetInput {
  generatedAt: string;
  chokaiPop: ParsedChokaiPopulationResult;
  agePopByDistrict: Map<string, ParsedDistrictAgeSummary>;
  areaData: ParsedDistrictAreaResult;
  facilitiesByDistrict: Map<string, DistrictFacilities>;
  stationsByDistrict: Map<string, DistrictStation[]>;
  busStopsByDistrict: ParsedGtfsStopsForDistricts;
  facilitiesPublishedAt: string;
  railwayYear: string;
}

/**
 * 各ソースを結合して `AreaCompareDataset` を構築し、Zod スキーマ検証を行う。
 */
export function buildAreaCompareDataset(
  input: BuildAreaCompareDatasetInput,
): AreaCompareDataset {
  const districts: DistrictRecord[] = [];
  let populationTotal = 0;
  let householdsTotal = 0;
  let chokaiTotal = 0;
  let stationCount = 0;
  let librariesTotal = 0;
  let kominkanTotal = 0;

  for (const spec of DISTRICT_SPECS) {
    const chokai = input.chokaiPop.byDistrict.get(spec.name);
    if (!chokai) {
      throw new Error(`Missing chokai population data for ${spec.name}`);
    }
    const age = input.agePopByDistrict.get(spec.name);
    if (!age) {
      throw new Error(`Missing age population data for ${spec.name}`);
    }
    if (age.total !== chokai.total) {
      throw new Error(
        `Population total mismatch for ${spec.name}: chokai=${chokai.total}, age=${age.total}`,
      );
    }

    const areaKm2 = input.areaData.areaByDistrictName.get(spec.name) ?? null;
    const isCentral = spec.areaType === "central";
    const isKotobukiCombined = KOTOBUKI_COMBINED_DISTRICTS.has(spec.name);
    if (!isCentral && !isKotobukiCombined && areaKm2 === null) {
      throw new Error(`Missing area data for suburban district ${spec.name}`);
    }

    const aggregatedAreaNote = isCentral
      ? `旧本庁管内13地区（第一〜松南）は市統計で一括集計（${input.areaData.centralCombinedKm2.toFixed(2)} km²）のため個別面積未公表`
      : `寿・寿台・松原の3地区は市統計で旧寿地区合算値（${input.areaData.kotobukiCombinedKm2.toFixed(2)} km²）として計上されているため個別面積未公表`;

    const facilities = input.facilitiesByDistrict.get(spec.name);
    if (!facilities) {
      throw new Error(`Missing facilities for ${spec.name}`);
    }

    const stations = input.stationsByDistrict.get(spec.name) ?? [];
    const transitBus = input.busStopsByDistrict.byDistrict.get(spec.name) ?? {
      busStops: [],
      busRoutes: [],
    };

    const migrationArea = MIGRATION_PORTAL_AREAS[spec.migrationAreaId];

    const record: DistrictRecord = {
      id: spec.id,
      code: spec.code,
      name: spec.name,
      displayName: spec.displayName,
      blockId: spec.blockId,
      blockName: spec.blockName,
      areaType: spec.areaType,
      areaTypeLabel: spec.areaTypeLabel,
      migrationPortalArea: migrationArea,
      population: {
        snapshotYm: input.chokaiPop.ym,
        asOfDate: input.chokaiPop.asOfDate,
        households: chokai.households,
        total: chokai.total,
        male: chokai.male,
        female: chokai.female,
        avgHouseholdSize: roundTo(chokai.total / chokai.households, 2),
        chokaiCount: chokai.chokaiCount,
        chokaiNames: chokai.chokaiNames,
        ageGroups: {
          youth0to14: age.youth0to14,
          youthPct: roundTo((age.youth0to14 / chokai.total) * 100, 1),
          working15to64: age.working15to64,
          workingPct: roundTo((age.working15to64 / chokai.total) * 100, 1),
          elderly65Plus: age.elderly65Plus,
          elderlyPct: roundTo((age.elderly65Plus / chokai.total) * 100, 1),
        },
      },
      areaReference:
        areaKm2 !== null
          ? {
              status: "available",
              areaKm2,
              densityPerKm2: roundTo(chokai.total / areaKm2, 1),
              asOfYear: input.areaData.asOfYear,
              note: `${input.areaData.asOfYear}年時点の地区別面積（${areaKm2.toFixed(2)} km²）をもとに ${input.chokaiPop.asOfDate} 人口から算出した参考値`,
            }
          : {
              status: "aggregated",
              areaKm2: null,
              densityPerKm2: null,
              asOfYear: input.areaData.asOfYear,
              note: aggregatedAreaNote,
            },
      transit: {
        stations,
        busStopCount: transitBus.busStops.length,
        busRouteCount: transitBus.busRoutes.length,
        busRoutes: transitBus.busRoutes,
        busStops: transitBus.busStops,
        railCoverageNote:
          stations.length === 0
            ? "地区内に鉄道駅はありません（JR線・上高地線の駅へは路線バスや車等での連絡となります）。"
            : null,
        busCoverageNote:
          transitBus.busStops.length === 0
            ? "ぐるっとまつもとバス（市公式 GTFS-JP 対象34路線）の停留所はありません。鉄道駅や民間の一般・高速バス、地域交通等は別途ご確認ください。"
            : null,
      },
      facilities,
      officialLinks: {
        chikuInfoUrl: spec.chikuInfoUrl,
        hazardMapPageUrl: OFFICIAL_AREA_COMPARE_LINKS.hazardMapTop,
        hazardMapPdfs: [...spec.hazardMapPdfs],
        disasterKarteUrl: spec.disasterKarteUrl,
        disasterKarteExtraUrl: spec.disasterKarteExtraUrl,
        digitalMapUrl: OFFICIAL_AREA_COMPARE_LINKS.digitalMap,
        migrationAreaUrl: migrationArea.url,
        migrationConsultUrl: OFFICIAL_AREA_COMPARE_LINKS.migrationConsult,
      },
    };

    districts.push(record);
    populationTotal += record.population.total;
    householdsTotal += record.population.households;
    chokaiTotal += record.population.chokaiCount;
    stationCount += record.transit.stations.length;
    librariesTotal += record.facilities.counts.libraries;
    kominkanTotal += record.facilities.counts.kominkan;
  }

  const dataset: AreaCompareDataset = {
    version: "1.0",
    generatedAt: input.generatedAt,
    site: "https://modata.raichonomichi.net",
    periods: {
      populationYm: input.chokaiPop.ym,
      populationAsOf: input.chokaiPop.asOfDate,
      areaAsOfYear: input.areaData.asOfYear,
      facilitiesPublishedAt: input.facilitiesPublishedAt,
      gtfsValidFrom: input.busStopsByDistrict.validFrom,
      gtfsValidUntil: input.busStopsByDistrict.validUntil,
      railwayYear: input.railwayYear,
    },
    cityTotals: {
      districtCount: districts.length,
      populationTotal,
      householdsTotal,
      chokaiTotal,
      centralAreaCombinedKm2: input.areaData.centralCombinedKm2,
      stationCount,
      mappedBusStopCount: input.busStopsByDistrict.mappedStopCount,
      librariesTotal,
      kominkanTotal,
    },
    coverageNotes: [...COVERAGE_NOTES],
    officialLinks: { ...OFFICIAL_AREA_COMPARE_LINKS },
    presets: [...COMPARISON_PRESETS],
    districts,
  };

  return areaCompareDatasetSchema.parse(dataset);
}
