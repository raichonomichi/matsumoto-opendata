import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  buildAreaCompareDataset,
  buildDistrictFacilitiesMap,
  createSpatialDistrictResolver,
  decodeMatsumotoSmallAreasTopoJson,
  parseDistrictAgePopulationTsv,
  parseDistrictAreaTsv,
  parseDistrictChokaiPopulationTsv,
  parseGtfsBusStopsForDistricts,
  parseLinkDataKominkanSupplements,
  parseRailwayStationsGeoJson,
  parseWagmapFacilities,
  type RawGtfsInputs,
} from "./area-compare/parsers";
import { extractZipTextEntries } from "./build-yamagoya";

const CHOKAI_POP_WORK_URL = "http://linkdata.org/work/rdf1s10409i";
const AGE_POP_WORK_URL = "http://linkdata.org/work/rdf1s10407i";
const DISTRICT_AREA_TSV_URL =
  "http://linkdata.org/download/rdf1s8696i/link/menseki_jinkousetai.txt";
const LINKDATA_FACILITY_TSV_URL =
  "http://linkdata.org/download/rdf1s9911i/link/matsumoto_public_facility.txt";

const WAGMAP_FACILITY_LIDS = [23, 24, 25, 26, 28, 29] as const;

const SMALL_AREA_TOPOJSON_URL =
  "https://geoshape.ex.nii.ac.jp/ka/topojson/2020/20/r2ka20202.topojson";

const MLIT_N02_ZIP_URL =
  "https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-24/N02-24_GML.zip";

const GTFS_FEED_URLS = {
  guruttomatsumotobus1:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus1/files/feed.zip?rid=current",
  guruttomatsumotobus2:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus2/files/feed.zip?rid=current",
} as const;

const OUTPUT_PATH = path.resolve("src/data/area-compare.json");

function facilityLayerUrl(lid: number): string {
  return `https://www2.wagmap.jp/matsumoto/matsumoto/opendata/map_3/CSV/opendata_${lid}.csv`;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return res.text();
}

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * LinkData ワークページから月別 TSV の URL（YYYYMM -> URL）を抽出する。
 */
export function extractLatestMonthlyUrlMap(
  html: string,
  workId: string,
  filePrefix: string,
): Map<string, string> {
  const pattern = new RegExp(
    `(?:https?:\\/\\/(?:[a-z0-9-]+\\.)?linkdata\\.org)?\\/download\\/${workId}\\/link\\/${filePrefix}_(\\d{6})\\.txt`,
    "gi",
  );
  const byYm = new Map<string, string>();
  for (const match of html.matchAll(pattern)) {
    const rawUrl = match[0];
    const ymCode = match[1];
    if (!ymCode) continue;
    const url = rawUrl.startsWith("/")
      ? `http://linkdata.org${rawUrl}`
      : rawUrl;
    if (!byYm.has(ymCode)) {
      byYm.set(ymCode, url);
    }
  }
  return byYm;
}

async function fetchGtfsInputs(
  feedId: keyof typeof GTFS_FEED_URLS,
): Promise<RawGtfsInputs> {
  const buffer = await fetchBuffer(GTFS_FEED_URLS[feedId]);
  const entries = extractZipTextEntries(buffer);
  const required = (name: string): string => {
    const content = entries.get(name);
    if (!content) {
      throw new Error(`GTFS feed ${feedId} is missing ${name}`);
    }
    return content;
  };

  return {
    feedId,
    feedInfoCsv: required("feed_info.txt"),
    routesCsv: required("routes.txt"),
    stopsCsv: required("stops.txt"),
    tripsCsv: required("trips.txt"),
    stopTimesCsv: required("stop_times.txt"),
  };
}

export async function runAreaComparePipeline(): Promise<void> {
  console.log(
    "Fetching LinkData work metadata, Wagmap facilities, e-Stat TopoJSON, N02-24, and GTFS-JP...",
  );

  const [
    chokaiWorkHtml,
    ageWorkHtml,
    areaTsv,
    linkDataFacilityTsv,
    topoJsonText,
    n02Buffer,
    gtfs1,
    gtfs2,
    ...facilityBuffers
  ] = await Promise.all([
    fetchText(CHOKAI_POP_WORK_URL),
    fetchText(AGE_POP_WORK_URL),
    fetchText(DISTRICT_AREA_TSV_URL),
    fetchText(LINKDATA_FACILITY_TSV_URL),
    fetchText(SMALL_AREA_TOPOJSON_URL),
    fetchBuffer(MLIT_N02_ZIP_URL),
    fetchGtfsInputs("guruttomatsumotobus1"),
    fetchGtfsInputs("guruttomatsumotobus2"),
    ...WAGMAP_FACILITY_LIDS.map((lid) => fetchBuffer(facilityLayerUrl(lid))),
  ]);

  const chokaiUrlMap = extractLatestMonthlyUrlMap(
    chokaiWorkHtml,
    "rdf1s10409i",
    "chikuchoukaibetsu",
  );
  const ageUrlMap = extractLatestMonthlyUrlMap(
    ageWorkHtml,
    "rdf1s10407i",
    "chikubetsu_nenreibetsu",
  );

  const commonYms = Array.from(chokaiUrlMap.keys())
    .filter((ym) => ageUrlMap.has(ym))
    .sort();
  const latestYm = commonYms[commonYms.length - 1];
  if (!latestYm) {
    throw new Error(
      "Could not find a common latest YYYYMM between rdf1s10409i and rdf1s10407i",
    );
  }

  const chokaiUrl = chokaiUrlMap.get(latestYm);
  const ageUrl = ageUrlMap.get(latestYm);
  if (!chokaiUrl || !ageUrl) {
    throw new Error(`Missing download URL for ${latestYm}`);
  }

  console.log(`Fetching district population TSVs for ${latestYm}...`);
  const [chokaiTsv, ageTsv] = await Promise.all([
    fetchText(chokaiUrl),
    fetchText(ageUrl),
  ]);

  const chokaiPop = parseDistrictChokaiPopulationTsv(chokaiTsv);
  const agePopByDistrict = parseDistrictAgePopulationTsv(ageTsv);
  const areaData = parseDistrictAreaTsv(areaTsv);
  const wagmapFacilities = parseWagmapFacilities(facilityBuffers);
  const kominkanSupplements = parseLinkDataKominkanSupplements(
    linkDataFacilityTsv,
    wagmapFacilities,
  );
  const allFacilities = [...wagmapFacilities, ...kominkanSupplements];
  const facilitiesByDistrict = buildDistrictFacilitiesMap(allFacilities);

  const smallAreas = decodeMatsumotoSmallAreasTopoJson(topoJsonText);
  const resolver = createSpatialDistrictResolver(smallAreas, wagmapFacilities);

  const n02Entries = extractZipTextEntries(n02Buffer);
  const stationGeoJson = n02Entries.get("N02-24_Station.geojson");
  if (!stationGeoJson) {
    throw new Error("N02-24_Station.geojson not found in N02-24_GML.zip");
  }
  const stationsByDistrict = parseRailwayStationsGeoJson(
    stationGeoJson,
    resolver,
  );

  const busStopsByDistrict = parseGtfsBusStopsForDistricts(
    [gtfs1, gtfs2],
    resolver,
  );

  const generatedAt = new Date().toISOString().slice(0, 10);
  const dataset = buildAreaCompareDataset({
    generatedAt,
    chokaiPop,
    agePopByDistrict,
    areaData,
    facilitiesByDistrict,
    stationsByDistrict,
    busStopsByDistrict,
    facilitiesPublishedAt: "2026-12-01",
    railwayYear: "2024（N02-24）",
  });

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(
    OUTPUT_PATH,
    `${JSON.stringify(dataset, null, 2)}\n`,
    "utf-8",
  );

  console.log(
    `Generated ${path.relative(process.cwd(), OUTPUT_PATH)} (${dataset.cityTotals.districtCount} districts, pop=${dataset.cityTotals.populationTotal}, stations=${dataset.cityTotals.stationCount}, busStops=${dataset.cityTotals.mappedBusStopCount})`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  await runAreaComparePipeline();
}
