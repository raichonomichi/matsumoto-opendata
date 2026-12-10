import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { areaCompareDatasetSchema } from "../src/lib/area-compare-schema";
import type { GtfsFeedId } from "../src/lib/last-bus-schema";
import { extractZipTextEntries } from "./build-yamagoya";
import {
  buildCarFreeDataset,
  type ParsedCarFreeGtfsFeed,
  parseRawCarFreeGtfsFeed,
} from "./car-free-check/parsers";

const GTFS_FEED_URLS: Record<GtfsFeedId, string> = {
  guruttomatsumotobus1:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus1/files/feed.zip?rid=current",
  guruttomatsumotobus2:
    "https://api.gtfs-data.jp/v2/organizations/matsumotocity/feeds/guruttomatsumotobus2/files/feed.zip?rid=current",
};

const AREA_COMPARE_PATH = path.resolve("src/data/area-compare.json");
const OUTPUT_PATH = path.resolve("src/data/car-free-check.json");

async function fetchRawFeed(
  feedId: GtfsFeedId,
): Promise<ParsedCarFreeGtfsFeed> {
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

  return parseRawCarFreeGtfsFeed({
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

export async function runCarFreeCheckPipeline(): Promise<void> {
  console.log("Fetching Matsumoto GTFS-JP feeds and loading district map...");
  const [feed1, feed2, areaCompareRaw] = await Promise.all([
    fetchRawFeed("guruttomatsumotobus1"),
    fetchRawFeed("guruttomatsumotobus2"),
    readFile(AREA_COMPARE_PATH, "utf-8"),
  ]);

  const areaCompare = areaCompareDatasetSchema.parse(
    JSON.parse(areaCompareRaw),
  );
  const generatedAt = new Date().toISOString().slice(0, 10);

  const dataset = buildCarFreeDataset({
    feeds: [feed1, feed2],
    areaCompare,
    generatedAt,
  });

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(dataset)}\n`, "utf-8");

  console.log(
    `Generated ${path.relative(process.cwd(), OUTPUT_PATH)} (${dataset.stats.districtCount} districts, ${dataset.stats.mappedStopCount} mapped stops, ${dataset.stats.routeCount} routes)`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  await runCarFreeCheckPipeline();
}
