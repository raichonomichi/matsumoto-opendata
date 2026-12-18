import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyLastBusStateToUrlParams,
  buildStatusBucketMap,
  DEFAULT_PRESET_ID,
  escapeHtml,
  filterAndSortCountdownItems,
  findTargetDateForPreset,
  formatDistanceLabel,
  formatLiveClockLabel,
  formatSimBannerLabel,
  getStatusBucket,
  hasBoardBucketsChanged,
  isLastBusSimPresetKey,
  type LastBusFilterCriteria,
  PIN_STORAGE_KEY,
  parseLastBusUrlParams,
  parsePinnedKeys,
  resolveActiveScopeLabel,
  resolvePresetDescription,
  resolveSelectionTarget,
  resolveSimulationPresetDateTime,
  STATUS_BADGE_MAP,
  searchStopSuggestions,
} from "./last-bus-client";
import {
  type CountdownCardItem,
  type CountdownStatus,
  getJstDateTimeParts,
} from "./last-bus-engine";
import { lastBusDatasetSchema } from "./last-bus-schema";

const dataset = lastBusDatasetSchema.parse(
  JSON.parse(readFileSync(path.resolve("src/data/last-bus.json"), "utf-8")),
);

function makeCardItem(
  overrides: Partial<CountdownCardItem> = {},
): CountdownCardItem {
  return {
    key: "k-default",
    stopIndex: 0,
    stopName: "松本駅お城口",
    stopLat: 36.2307,
    stopLng: 137.9653,
    routeIndex: 0,
    routeKey: "guruttomatsumotobus1:10",
    routeId: "10",
    feedId: "guruttomatsumotobus1",
    feedLabel: "アルピコ・市営バス",
    routeName: "信大横田循環線",
    routeColor: "FF9900",
    routeTextColor: "FFFFFF",
    isCircular: true,
    headsign: "信州大学前",
    platformCode: "23",
    isOrigin: true,
    isNearTerminal: false,
    status: "running",
    remainingSeconds: 4500,
    firstDepartureMinutes: 360,
    lastDepartureMinutes: 1330,
    nextDepartureMinutes: 1200,
    remainingTrips: 3,
    totalTrips: 20,
    lastTrips: [1200, 1260, 1330],
    todayDepartures: [360, 1200, 1260, 1330],
    registeredDaysLabels: ["平日（月〜金）"],
    activeServiceLabels: ["平日（月〜金）"],
    nextOperating: null,
    ...overrides,
  };
}

function makeCriteria(
  overrides: Partial<LastBusFilterCriteria> = {},
): LastBusFilterCriteria {
  return {
    viewMode: "stop",
    selectedRouteKey: "all",
    feedFilter: "all",
    statusFilter: "all",
    keywordFilter: "",
    sortOrder: "urgent",
    pinFirst: true,
    pinnedKeys: new Set<string>(),
    ...overrides,
  };
}

describe("last-bus-client HTML and storage helpers", () => {
  it("escapes HTML special characters while preserving safe Japanese and ASCII text", () => {
    expect(escapeHtml(`<script>alert("x&'y")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&amp;&#39;y&quot;)&lt;/script&gt;",
    );
    expect(escapeHtml("松本駅お城口 (23番のりば)")).toBe(
      "松本駅お城口 (23番のりば)",
    );
  });

  it("parses pinned keys safely from JSON storage strings", () => {
    expect(PIN_STORAGE_KEY).toBe("modata:last-bus:pins:v1");
    expect([...parsePinnedKeys('["a","b","a",123,null]')]).toEqual(["a", "b"]);
    expect([...parsePinnedKeys(null)]).toEqual([]);
    expect([...parsePinnedKeys("")]).toEqual([]);
    expect([...parsePinnedKeys("{broken")]).toEqual([]);
    expect([...parsePinnedKeys('{"a":1}')]).toEqual([]);
    expect([...parsePinnedKeys("123")]).toEqual([]);
  });
});

describe("last-bus-client URL state and selection resolution", () => {
  it("parses defaults, presets, stops, routes mode, and JST simulation time", () => {
    const emptyState = parseLastBusUrlParams(new URLSearchParams(), dataset);
    expect(emptyState).toEqual({
      viewMode: "stop",
      activePresetId: DEFAULT_PRESET_ID,
      activeStopIndex: null,
      selectedRouteKey: "all",
      simDateTime: null,
      activeSimPreset: "now",
    });

    const presetState = parseLastBusUrlParams(
      new URLSearchParams("stop=asama-onsen"),
      dataset,
    );
    expect(presetState.viewMode).toBe("stop");
    expect(presetState.activePresetId).toBe("asama-onsen");
    expect(presetState.activeStopIndex).toBeNull();

    const stopIdx = dataset.stops.findIndex((s) => s.name === "松本駅お城口");
    expect(stopIdx).toBeGreaterThanOrEqual(0);
    const stopState = parseLastBusUrlParams(
      new URLSearchParams("stop=松本駅お城口"),
      dataset,
    );
    expect(stopState.activeStopIndex).toBe(stopIdx);
    expect(stopState.activePresetId).toBeNull();

    const unknownStopState = parseLastBusUrlParams(
      new URLSearchParams("stop=存在しない停留所"),
      dataset,
    );
    expect(unknownStopState.activePresetId).toBe(DEFAULT_PRESET_ID);
    expect(unknownStopState.activeStopIndex).toBeNull();

    const firstRouteKey = dataset.routes[0].key;
    const routesState = parseLastBusUrlParams(
      new URLSearchParams(
        `mode=routes&route=${encodeURIComponent(firstRouteKey)}`,
      ),
      dataset,
    );
    expect(routesState.viewMode).toBe("routes");
    expect(routesState.selectedRouteKey).toBe(firstRouteKey);

    const invalidRouteState = parseLastBusUrlParams(
      new URLSearchParams("mode=routes&route=unknown-route"),
      dataset,
    );
    expect(invalidRouteState.viewMode).toBe("routes");
    expect(invalidRouteState.selectedRouteKey).toBe("all");

    const simState = parseLastBusUrlParams(
      new URLSearchParams("at=2026-11-27T20:30"),
      dataset,
    );
    expect(simState.activeSimPreset).toBe("custom");
    expect(simState.simDateTime?.toISOString()).toBe(
      "2026-11-27T11:30:00.000Z",
    );

    const invalidSim1 = parseLastBusUrlParams(
      new URLSearchParams("at=2026-02-30T10:00"),
      dataset,
    );
    expect(invalidSim1.simDateTime).toBeNull();
    expect(invalidSim1.activeSimPreset).toBe("now");

    const invalidSim2 = parseLastBusUrlParams(
      new URLSearchParams("at=invalid"),
      dataset,
    );
    expect(invalidSim2.simDateTime).toBeNull();
    expect(invalidSim2.activeSimPreset).toBe("now");
  });

  it("round-trips state to URLSearchParams while omitting default preset and preserving unrelated params", () => {
    const params = new URLSearchParams(
      "utm_source=test&stop=old&mode=routes&route=old&at=old",
    );
    applyLastBusStateToUrlParams(
      params,
      {
        viewMode: "stop",
        activePresetId: DEFAULT_PRESET_ID,
        activeStopIndex: null,
        selectedRouteKey: "all",
        simDateTime: null,
      },
      dataset,
    );
    expect(params.get("utm_source")).toBe("test");
    expect(params.has("stop")).toBe(false);
    expect(params.has("mode")).toBe(false);
    expect(params.has("route")).toBe(false);
    expect(params.has("at")).toBe(false);

    const firstRouteKey = dataset.routes[0].key;
    const simAt = new Date("2026-11-27T21:15:00+09:00");
    applyLastBusStateToUrlParams(
      params,
      {
        viewMode: "routes",
        activePresetId: null,
        activeStopIndex: null,
        selectedRouteKey: firstRouteKey,
        simDateTime: simAt,
      },
      dataset,
    );
    const restoredRoute = parseLastBusUrlParams(params, dataset);
    expect(restoredRoute.viewMode).toBe("routes");
    expect(restoredRoute.selectedRouteKey).toBe(firstRouteKey);
    expect(restoredRoute.simDateTime?.getTime()).toBe(simAt.getTime());

    const stopIdx = dataset.stops.findIndex((s) => s.name === "信州大学前");
    applyLastBusStateToUrlParams(
      params,
      {
        viewMode: "stop",
        activePresetId: null,
        activeStopIndex: stopIdx,
        selectedRouteKey: "all",
        simDateTime: null,
      },
      dataset,
    );
    const restoredStop = parseLastBusUrlParams(params, dataset);
    expect(restoredStop.viewMode).toBe("stop");
    expect(restoredStop.activeStopIndex).toBe(stopIdx);
    expect(restoredStop.activePresetId).toBeNull();
    expect(params.get("utm_source")).toBe("test");
  });

  it("resolves SelectionTarget across routes, stops, out-of-bounds stops, and empty presets", () => {
    expect(
      resolveSelectionTarget(dataset, {
        viewMode: "routes",
        activePresetId: "asama-onsen",
        activeStopIndex: 3,
      }),
    ).toEqual({ kind: "all_routes" });

    expect(
      resolveSelectionTarget(dataset, {
        viewMode: "stop",
        activePresetId: null,
        activeStopIndex: 5,
      }),
    ).toEqual({ kind: "stop", stopIndex: 5 });

    expect(
      resolveSelectionTarget(dataset, {
        viewMode: "stop",
        activePresetId: "asama-onsen",
        activeStopIndex: 99999,
      }),
    ).toEqual({ kind: "preset", presetId: "asama-onsen" });

    expect(
      resolveSelectionTarget(
        { presets: [], stops: dataset.stops },
        {
          viewMode: "stop",
          activePresetId: null,
          activeStopIndex: -1,
        },
      ),
    ).toEqual({ kind: "preset", presetId: DEFAULT_PRESET_ID });
  });
});

describe("last-bus-client simulation preset dates", () => {
  it("finds next weekday and holiday dates including national holiday overrides", () => {
    const saturday = new Date("2026-11-28T10:00:00+09:00");
    expect(findTargetDateForPreset(dataset.services, "weekday", saturday)).toBe(
      "2026-11-30",
    );
    expect(findTargetDateForPreset(dataset.services, "holiday", saturday)).toBe(
      "2026-11-28",
    );

    const wednesday = new Date("2026-11-25T10:00:00+09:00");
    expect(
      findTargetDateForPreset(dataset.services, "holiday", wednesday),
    ).toBe("2026-11-28");

    // 2026-11-23 (Monday) is Labor Thanksgiving Day: holiday schedule applies
    const laborThanksgiving = new Date("2026-11-23T10:00:00+09:00");
    expect(
      findTargetDateForPreset(dataset.services, "weekday", laborThanksgiving),
    ).toBe("2026-11-24");
    expect(
      findTargetDateForPreset(dataset.services, "holiday", laborThanksgiving),
    ).toBe("2026-11-23");

    expect(findTargetDateForPreset([], "weekday", saturday)).toBe("2026-11-28");
  });

  it("resolves all simulation presets and validates preset keys", () => {
    expect(isLastBusSimPresetKey("now")).toBe(true);
    expect(isLastBusSimPresetKey("tonight-20")).toBe(true);
    expect(isLastBusSimPresetKey("tonight-21")).toBe(true);
    expect(isLastBusSimPresetKey("weekday-1930")).toBe(true);
    expect(isLastBusSimPresetKey("holiday-1930")).toBe(true);
    expect(isLastBusSimPresetKey("custom")).toBe(false);

    const baseNow = new Date("2026-11-28T14:00:00+09:00"); // Saturday
    expect(
      resolveSimulationPresetDateTime("now", dataset.services, baseNow),
    ).toBeNull();
    expect(
      resolveSimulationPresetDateTime(
        "tonight-20",
        dataset.services,
        baseNow,
      )?.toISOString(),
    ).toBe("2026-11-28T11:00:00.000Z");
    expect(
      resolveSimulationPresetDateTime(
        "tonight-21",
        dataset.services,
        baseNow,
      )?.toISOString(),
    ).toBe("2026-11-28T12:00:00.000Z");
    expect(
      resolveSimulationPresetDateTime(
        "weekday-1930",
        dataset.services,
        baseNow,
      )?.toISOString(),
    ).toBe("2026-11-30T10:30:00.000Z");
    expect(
      resolveSimulationPresetDateTime(
        "holiday-1930",
        dataset.services,
        baseNow,
      )?.toISOString(),
    ).toBe("2026-11-28T10:30:00.000Z");
  });
});

describe("last-bus-client filtering, sorting, and stop search", () => {
  const sampleItems: CountdownCardItem[] = [
    makeCardItem({
      key: "item-imminent",
      routeKey: "guruttomatsumotobus1:10",
      routeName: "信大横田循環線",
      stopName: "松本駅お城口",
      headsign: "信州大学前",
      platformCode: "23",
      feedId: "guruttomatsumotobus1",
      feedLabel: "アルピコ・市営バス",
      status: "imminent",
      remainingSeconds: 600,
      nextDepartureMinutes: 1210,
      lastDepartureMinutes: 1330,
    }),
    makeCardItem({
      key: "item-soon",
      routeKey: "guruttomatsumotobus2:11",
      routeName: "タウンスニーカー東コース",
      stopName: "松本バスターミナル北",
      headsign: "松本城・市役所前",
      platformCode: "5",
      feedId: "guruttomatsumotobus2",
      feedLabel: "タウンスニーカー・地域バス",
      status: "soon",
      remainingSeconds: 3600,
      nextDepartureMinutes: 1180,
      lastDepartureMinutes: 1360,
    }),
    makeCardItem({
      key: "item-running-boundary",
      routeKey: "guruttomatsumotobus1:20",
      routeName: "浅間線",
      stopName: "浅間温泉",
      headsign: "松本駅お城口",
      platformCode: "",
      feedId: "guruttomatsumotobus1",
      feedLabel: "アルピコ・市営バス",
      status: "running",
      remainingSeconds: 3601,
      nextDepartureMinutes: 1160,
      lastDepartureMinutes: 1280,
    }),
    makeCardItem({
      key: "item-ended",
      routeKey: "guruttomatsumotobus2:11",
      routeName: "タウンスニーカー東コース",
      stopName: "松本バスターミナル北",
      headsign: "イオンモール松本",
      platformCode: "5",
      feedId: "guruttomatsumotobus2",
      feedLabel: "タウンスニーカー・地域バス",
      status: "ended",
      remainingSeconds: null,
      nextDepartureMinutes: null,
      lastDepartureMinutes: 1100,
    }),
  ];

  it("filters by route (only in routes mode), feed, status, and keyword without mutating input", () => {
    const snapshot = [...sampleItems];

    // selectedRouteKey does not filter in stop mode
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({
          viewMode: "stop",
          selectedRouteKey: "guruttomatsumotobus2:11",
        }),
      ),
    ).toHaveLength(4);
    expect(sampleItems).toEqual(snapshot);

    // selectedRouteKey filters in routes mode
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({
          viewMode: "routes",
          selectedRouteKey: "guruttomatsumotobus2:11",
        }),
      ).map((i) => i.key),
    ).toEqual(["item-soon", "item-ended"]);

    // feedFilter
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ feedFilter: "guruttomatsumotobus1" }),
      ).map((i) => i.key),
    ).toEqual(["item-imminent", "item-running-boundary"]);

    // statusFilter: active, within60 (<= 3600 boundary), pinned
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ statusFilter: "active" }),
      ).map((i) => i.key),
    ).toEqual(["item-imminent", "item-soon", "item-running-boundary"]);

    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ statusFilter: "within60" }),
      ).map((i) => i.key),
    ).toEqual(["item-imminent", "item-soon"]);

    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({
          statusFilter: "pinned",
          pinnedKeys: new Set(["item-ended"]),
        }),
      ).map((i) => i.key),
    ).toEqual(["item-ended"]);

    // keywordFilter across platformCode, headsign, routeName, feedLabel
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ keywordFilter: "  23番  " }),
      ).map((i) => i.key),
    ).toEqual(["item-imminent"]);

    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ keywordFilter: "イオンモール" }),
      ).map((i) => i.key),
    ).toEqual(["item-ended"]);
  });

  it("sorts items with pinFirst and all 4 sort orders deterministically", () => {
    const pinned = new Set(["item-ended"]);

    // urgent + pinFirst=true puts pinned ended item first
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({
          sortOrder: "urgent",
          pinFirst: true,
          pinnedKeys: pinned,
        }),
      ).map((i) => i.key),
    ).toEqual([
      "item-ended",
      "item-imminent",
      "item-soon",
      "item-running-boundary",
    ]);

    // urgent + pinFirst=false orders by statusRank
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({
          sortOrder: "urgent",
          pinFirst: false,
          pinnedKeys: pinned,
        }),
      ).map((i) => i.key),
    ).toEqual([
      "item-imminent",
      "item-soon",
      "item-running-boundary",
      "item-ended",
    ]);

    // latest: active items sorted by lastDepartureMinutes desc, then inactive
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ sortOrder: "latest", pinFirst: false }),
      ).map((i) => i.key),
    ).toEqual([
      "item-soon",
      "item-imminent",
      "item-running-boundary",
      "item-ended",
    ]);

    // next: ascending nextDepartureMinutes (null last)
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ sortOrder: "next", pinFirst: false }),
      ).map((i) => i.key),
    ).toEqual([
      "item-running-boundary",
      "item-soon",
      "item-imminent",
      "item-ended",
    ]);

    // route: routeName -> stopName -> headsign tie-breaker ("イオンモール松本" < "松本城・市役所前" in "ja")
    expect(
      filterAndSortCountdownItems(
        sampleItems,
        makeCriteria({ sortOrder: "route", pinFirst: false }),
      ).map((i) => i.key),
    ).toEqual([
      "item-ended",
      "item-soon",
      "item-imminent",
      "item-running-boundary",
    ]);
  });

  it("searches stop suggestions with prefix priority, routeCount descending, and limit", () => {
    const mockStops = [
      { name: "南松本駅", routeCount: 10 },
      { name: "松本駅お城口", routeCount: 20 },
      { name: "松本バスターミナル", routeCount: 25 },
      { name: "松本城・市役所前", routeCount: 8 },
      { name: "信州大学前", routeCount: 15 },
    ];

    expect(searchStopSuggestions(mockStops, "   ")).toEqual([]);
    expect(searchStopSuggestions(mockStops, "松本", 0)).toEqual([]);

    // Prefix matches ("松本...") come before substring match ("南松本駅"), sorted by routeCount desc
    const results = searchStopSuggestions(mockStops, "松本", 3);
    expect(results.map((r) => r.name)).toEqual([
      "松本バスターミナル",
      "松本駅お城口",
      "松本城・市役所前",
    ]);

    // Uncapped returns 南松本駅 as 4th
    expect(
      searchStopSuggestions(mockStops, "松本", 10).map((r) => r.name),
    ).toEqual([
      "松本バスターミナル",
      "松本駅お城口",
      "松本城・市役所前",
      "南松本駅",
    ]);

    // Real dataset search caps at 12 by default
    expect(
      searchStopSuggestions(dataset.stops, "松本").length,
    ).toBeLessThanOrEqual(12);
  });
});

describe("last-bus-client status buckets and presentation helpers", () => {
  it("tracks status buckets and detects date, size, and value changes", () => {
    const itemA = makeCardItem({
      key: "a",
      status: "running",
      nextDepartureMinutes: 1200,
    });
    const itemB = makeCardItem({
      key: "b",
      status: "ended",
      nextDepartureMinutes: null,
    });

    expect(getStatusBucket(itemA)).toBe("running:1200");
    expect(getStatusBucket(itemB)).toBe("ended:none");

    const map1 = buildStatusBucketMap([itemA, itemB]);
    const mapSame = buildStatusBucketMap([itemA, itemB]);
    const mapDiffStatus = buildStatusBucketMap([
      { ...itemA, status: "soon" },
      itemB,
    ]);
    const mapDiffDep = buildStatusBucketMap([
      { ...itemA, nextDepartureMinutes: 1230 },
      itemB,
    ]);
    const mapDiffSize = buildStatusBucketMap([itemA]);

    expect(
      hasBoardBucketsChanged("2026-11-27", map1, "2026-11-27", mapSame),
    ).toBe(false);
    expect(
      hasBoardBucketsChanged("2026-11-27", map1, "2026-11-28", mapSame),
    ).toBe(true);
    expect(
      hasBoardBucketsChanged("2026-11-27", map1, "2026-11-27", mapDiffSize),
    ).toBe(true);
    expect(
      hasBoardBucketsChanged("2026-11-27", map1, "2026-11-27", mapDiffStatus),
    ).toBe(true);
    expect(
      hasBoardBucketsChanged("2026-11-27", map1, "2026-11-27", mapDiffDep),
    ).toBe(true);
  });

  it("formats distances, clocks, simulation banners, scope labels, and status badges", () => {
    expect(formatDistanceLabel(0.24)).toBe("約240m");
    expect(formatDistanceLabel(1.0)).toBe("約1.0km");
    expect(formatDistanceLabel(2.36)).toBe("約2.4km");

    const jst = getJstDateTimeParts(new Date("2026-11-27T19:05:09+09:00"));
    expect(formatLiveClockLabel(jst)).toBe("2026/11/27 (金) 19:05:09 JST");
    expect(formatSimBannerLabel(jst)).toBe(
      "日時シミュレーション中: 2026-11-27 (金) 19:05 JST 基準の終バスを表示しています。",
    );

    const stopIdx = dataset.stops.findIndex((s) => s.name === "松本駅お城口");
    expect(
      resolvePresetDescription(dataset, {
        activeStopIndex: stopIdx,
        activePresetId: null,
      }),
    ).toContain("停留所「松本駅お城口」");
    expect(
      resolvePresetDescription(dataset, {
        activeStopIndex: null,
        activePresetId: "asama-onsen",
      }),
    ).toBe(dataset.presets.find((p) => p.id === "asama-onsen")?.description);

    expect(
      resolveActiveScopeLabel(dataset, {
        viewMode: "routes",
        activeStopIndex: null,
        activePresetId: null,
        selectedRouteKey: "all",
      }),
    ).toBe(`表示中: 全${dataset.stats.routeCount}路線（起点・方面別）`);
    expect(
      resolveActiveScopeLabel(dataset, {
        viewMode: "routes",
        activeStopIndex: null,
        activePresetId: null,
        selectedRouteKey: dataset.routes[0].key,
      }),
    ).toBe(`表示中: ${dataset.routes[0].name}（全起点）`);
    expect(
      resolveActiveScopeLabel(dataset, {
        viewMode: "stop",
        activeStopIndex: stopIdx,
        activePresetId: null,
        selectedRouteKey: "all",
      }),
    ).toBe("表示中: 松本駅お城口");
    expect(
      resolveActiveScopeLabel(dataset, {
        viewMode: "stop",
        activeStopIndex: null,
        activePresetId: "asama-onsen",
        selectedRouteKey: "all",
      }),
    ).toBe("表示中: 浅間温泉");

    const statuses: CountdownStatus[] = [
      "imminent",
      "soon",
      "running",
      "ended",
      "suspended",
    ];
    for (const status of statuses) {
      expect(STATUS_BADGE_MAP[status].label.length).toBeGreaterThan(0);
      expect(STATUS_BADGE_MAP[status].badgeClass.length).toBeGreaterThan(0);
      expect(STATUS_BADGE_MAP[status].timerClass.length).toBeGreaterThan(0);
    }
  });
});
