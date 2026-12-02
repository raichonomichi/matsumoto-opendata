import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { GtfsFeedId } from "../src/lib/last-bus-schema";
import { extractZipTextEntries } from "./build-yamagoya";
import { CURATED_FACILITY_SPECS } from "./daytime-bus/curation";
import {
  buildDaytimeBusDataset,
  type MhlwMatchedFacility,
  type ParsedDaytimeGtfsFeed,
  parseMhlwFacilityCsv,
  parseRawDaytimeGtfsFeed,
} from "./daytime-bus/parsers";

const GTFS_FEED_URLS: Record<GtfsFeedId, string> = {
  guruttomatsumotobus1:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus1/files/feed.zip?rid=current",
  guruttomatsumotobus2:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus2/files/feed.zip?rid=current",
};

const MHLW_SNAPSHOT_DATE = "2026-06-01";
const MHLW_HOSPITAL_URL =
  "https://www.mhlw.go.jp/content/11121000/01-1_hospital_facility_info_20260601.csv.zip";
const MHLW_CLINIC_URL =
  "https://www.mhlw.go.jp/content/11121000/02-1_clinic_facility_info_20260601.csv.zip";

const OUTPUT_PATH = path.resolve("src/data/daytime-bus.json");

async function fetchRawDaytimeGtfsFeed(
  feedId: GtfsFeedId,
): Promise<ParsedDaytimeGtfsFeed> {
  const url = GTFS_FEED_URLS[feedId];
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const entries = extractZipTextEntries(buffer);

  const required = (name: string): string => {
    const content = entries.get(name);
    if (!content) {
      throw new Error(`GTFS feed ${feedId} is missing ${name}`);
    }
    return content;
  };

  return parseRawDaytimeGtfsFeed({
    feedId,
    feedInfoCsv: required("feed_info.txt"),
    routesCsv: required("routes.txt"),
    stopsCsv: required("stops.txt"),
    tripsCsv: required("trips.txt"),
    calendarCsv: required("calendar.txt"),
    calendarDatesCsv: entries.get("calendar_dates.txt"),
    stopTimesCsv: required("stop_times.txt"),
  });
}

async function fetchMhlwCsv(
  url: string,
  expectedEntryName: string,
): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const entries = extractZipTextEntries(buffer);
  const csv = entries.get(expectedEntryName) ?? entries.values().next().value;
  if (!csv) {
    throw new Error(`MHLW ZIP at ${url} contained no CSV entry`);
  }
  return csv;
}

export async function runDaytimeBusPipeline(): Promise<void> {
  console.log(
    "Fetching Matsumoto GTFS-JP feeds and MHLW Medical Info Net (2026-06-01)...",
  );

  const [feed1, feed2, hospitalCsv, clinicCsv] = await Promise.all([
    fetchRawDaytimeGtfsFeed("guruttomatsumotobus1"),
    fetchRawDaytimeGtfsFeed("guruttomatsumotobus2"),
    fetchMhlwCsv(MHLW_HOSPITAL_URL, "01-1_hospital_facility_info_20260601.csv"),
    fetchMhlwCsv(MHLW_CLINIC_URL, "02-1_clinic_facility_info_20260601.csv"),
  ]);

  const hospitalIds = new Set(
    CURATED_FACILITY_SPECS.filter(
      (f) => f.mhlwKind === "hospital" && f.mhlwId !== null,
    ).map((f) => f.mhlwId as string),
  );
  const clinicIds = new Set(
    CURATED_FACILITY_SPECS.filter(
      (f) => f.mhlwKind === "clinic" && f.mhlwId !== null,
    ).map((f) => f.mhlwId as string),
  );

  const mhlwFacilities = new Map<string, MhlwMatchedFacility>([
    ...parseMhlwFacilityCsv({
      csvText: hospitalCsv,
      targetIds: hospitalIds,
      sourceFile: "01-1_hospital_facility_info_20260601.csv",
    }),
    ...parseMhlwFacilityCsv({
      csvText: clinicCsv,
      targetIds: clinicIds,
      sourceFile: "02-1_clinic_facility_info_20260601.csv",
    }),
  ]);

  const generatedAt = new Date().toISOString().slice(0, 10);
  const dataset = buildDaytimeBusDataset({
    feeds: [feed1, feed2],
    mhlwFacilities,
    mhlwSnapshotDate: MHLW_SNAPSHOT_DATE,
    generatedAt,
  });

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(dataset)}\n`, "utf-8");

  console.log(
    `Generated ${path.relative(process.cwd(), OUTPUT_PATH)} (${dataset.stats.pilotRouteCount} pilot routes, ${dataset.stats.uncoveredRouteCount} uncovered routes, ${dataset.stats.pilotStopCount} pilot stops, ${dataset.stats.uncoveredStopCount} uncovered stops, ${dataset.stats.tripCount} trips, ${dataset.stats.facilityCount} facilities)`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  await runDaytimeBusPipeline();
}
