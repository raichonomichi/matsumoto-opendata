import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectReachableServiceIds,
  HOME_SERVICES_HEADING,
  PURPOSE_ENTRY_SPECS,
  resolveHomeNavigation,
  STANDALONE_WEATHER_SPEC,
} from "./home-navigation";
import { type ServiceMeta, serviceSchema } from "./schemas";

async function loadServiceManifests(): Promise<ServiceMeta[]> {
  const dir = path.resolve("src/content/services");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  const manifests: ServiceMeta[] = [];
  for (const file of files) {
    const raw = await readFile(path.join(dir, file), "utf-8");
    manifests.push(serviceSchema.parse(JSON.parse(raw)));
  }
  return manifests;
}

describe("home-navigation", () => {
  it("resolves the exact 8 purpose entries and standalone weather section from service manifests", async () => {
    const services = await loadServiceManifests();
    const published = services.filter(
      (s) => s.status === "published" || s.status === "beta",
    );
    expect(published).toHaveLength(12);

    const navigation = resolveHomeNavigation(services);
    expect(navigation.sectionHeading).toBe("松本で、何をしたいですか？");
    expect(HOME_SERVICES_HEADING).toBe("松本で、何をしたいですか？");

    expect(navigation.entries).toHaveLength(8);
    expect(navigation.entries.map((entry) => entry.title)).toEqual([
      "松本で暮らす・通う",
      "車を使わず通院・買い物に行く",
      "外で勉強・仕事をする",
      "松本の街を旅する",
      "松本から山へ行く",
      "松本をデータで知る",
      "子どもと出かける",
      "松本で住む場所を探す",
    ]);
    expect(navigation.entries.map((entry) => entry.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);

    expect(
      navigation.entries.map((entry) =>
        entry.services.map((item) => item.service.id),
      ),
    ).toEqual([
      ["last-bus", "sentou"],
      ["daytime-bus"],
      ["free-wifi"],
      ["matsumoto-castle", "sentou", "last-bus"],
      ["yamagoya", "sentou"],
      ["population", "library-usage"],
      ["oyako-odekake"],
      ["car-free-check", "area-compare"],
    ]);

    expect(navigation.standaloneSection.heading).toBe(
      "今日の松本を、過去と比べる",
    );
    expect(STANDALONE_WEATHER_SPEC.heading).toBe("今日の松本を、過去と比べる");
    expect(navigation.standaloneSection.item.service.id).toBe(
      "matsumoto-weather-history",
    );
    expect(navigation.standaloneSection.item.service.path).toBe(
      "/matsumoto-weather-history/",
    );
    expect(
      navigation.entries.some((entry) =>
        entry.services.some(
          (item) => item.service.id === "matsumoto-weather-history",
        ),
      ),
    ).toBe(false);
  });

  it("covers all 12 published services and resolves canonical paths", async () => {
    const services = await loadServiceManifests();
    const published = services.filter(
      (s) => s.status === "published" || s.status === "beta",
    );
    const navigation = resolveHomeNavigation(services);
    const reachableIds = collectReachableServiceIds(navigation);

    expect(new Set(reachableIds)).toEqual(new Set(published.map((s) => s.id)));
    expect(reachableIds).toHaveLength(12);

    const canonicalPaths = new Map(published.map((s) => [s.id, s.path]));
    for (const entry of navigation.entries) {
      expect(entry.scene.trim().length).toBeGreaterThan(0);
      for (const item of entry.services) {
        expect(item.service.path).toBe(canonicalPaths.get(item.service.id));
        expect(item.sceneDescription.trim().length).toBeGreaterThan(0);
      }
    }
    expect(navigation.standaloneSection.item.service.path).toBe(
      canonicalPaths.get("matsumoto-weather-history"),
    );
    expect(
      navigation.standaloneSection.item.sceneDescription.trim().length,
    ).toBeGreaterThan(0);
  });

  it("gives duplicated services distinct, scene-specific descriptions while separating daytime-bus and last-bus", async () => {
    const services = await loadServiceManifests();
    const navigation = resolveHomeNavigation(services);

    const sentouLinks = navigation.entries.flatMap((entry) =>
      entry.services
        .filter((item) => item.service.id === "sentou")
        .map((item) => ({ entryId: entry.id, ...item })),
    );
    expect(sentouLinks).toHaveLength(3);
    expect(sentouLinks.map((item) => item.entryId)).toEqual([
      "live-and-commute",
      "explore-town",
      "head-to-mountains",
    ]);
    expect(new Set(sentouLinks.map((item) => item.service.path))).toEqual(
      new Set(["/sentou/"]),
    );
    expect(new Set(sentouLinks.map((item) => item.sceneDescription)).size).toBe(
      3,
    );

    const lastBusLinks = navigation.entries.flatMap((entry) =>
      entry.services
        .filter((item) => item.service.id === "last-bus")
        .map((item) => ({ entryId: entry.id, ...item })),
    );
    expect(lastBusLinks).toHaveLength(2);
    expect(lastBusLinks.map((item) => item.entryId)).toEqual([
      "live-and-commute",
      "explore-town",
    ]);
    expect(new Set(lastBusLinks.map((item) => item.service.path))).toEqual(
      new Set(["/last-bus/"]),
    );
    expect(
      new Set(lastBusLinks.map((item) => item.sceneDescription)).size,
    ).toBe(2);

    const daytimeBusLinks = navigation.entries.flatMap((entry) =>
      entry.services
        .filter((item) => item.service.id === "daytime-bus")
        .map((item) => ({ entryId: entry.id, ...item })),
    );
    expect(daytimeBusLinks).toHaveLength(1);
    expect(daytimeBusLinks[0]?.entryId).toBe("errands-without-car");
    expect(daytimeBusLinks[0]?.service.path).toBe("/daytime-bus/");
  });

  it("enables all planned theme entries (daytime errands, child-rearing, and migration)", () => {
    const combinedText = PURPOSE_ENTRY_SPECS.map(
      (entry) => `${entry.title} ${entry.scene}`,
    ).join("\n");

    expect(combinedText).toContain("車を使わず通院・買い物に行く");
    expect(combinedText).toContain("子どもと出かける");
    expect(combinedText).toContain("松本で住む場所を探す");
    expect(combinedText).toContain("移住");
  });

  it("throws when a required service is missing or draft, and accepts beta services", async () => {
    const services = await loadServiceManifests();

    const withoutFreeWifi = services.filter((s) => s.id !== "free-wifi");
    expect(() => resolveHomeNavigation(withoutFreeWifi)).toThrow(
      'Service "free-wifi" referenced in home navigation was not found among published services',
    );

    const withDraftSentou = services.map((s) =>
      s.id === "sentou" ? { ...s, status: "draft" as const } : s,
    );
    expect(() => resolveHomeNavigation(withDraftSentou)).toThrow(
      'Service "sentou" referenced in home navigation was not found among published services',
    );

    const withBetaWeather = services.map((s) =>
      s.id === "matsumoto-weather-history"
        ? { ...s, status: "beta" as const }
        : s,
    );
    const resolved = resolveHomeNavigation(withBetaWeather);
    expect(resolved.standaloneSection.item.service.status).toBe("beta");
  });
});
