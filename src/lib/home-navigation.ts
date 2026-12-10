import type { ServiceMeta } from "./schemas";

export type PurposeEntryId =
  | "live-and-commute"
  | "errands-without-car"
  | "study-and-work"
  | "explore-town"
  | "head-to-mountains"
  | "understand-with-data"
  | "go-out-with-kids"
  | "find-a-place-to-live";

export interface PurposeServiceSpec {
  readonly serviceId: string;
  readonly sceneDescription: string;
}

export interface PurposeEntrySpec {
  readonly id: PurposeEntryId;
  readonly title: string;
  readonly scene: string;
  readonly services: readonly PurposeServiceSpec[];
}

export interface StandaloneSectionSpec {
  readonly heading: string;
  readonly intro: string;
  readonly service: PurposeServiceSpec;
}

export interface ResolvedServiceLink {
  readonly service: ServiceMeta;
  readonly sceneDescription: string;
}

export interface ResolvedPurposeEntry {
  readonly id: PurposeEntryId;
  readonly order: number;
  readonly title: string;
  readonly scene: string;
  readonly services: readonly ResolvedServiceLink[];
}

export interface ResolvedStandaloneSection {
  readonly heading: string;
  readonly intro: string;
  readonly item: ResolvedServiceLink;
}

export interface HomeNavigation {
  readonly sectionHeading: string;
  readonly sectionDescription: string;
  readonly entries: readonly ResolvedPurposeEntry[];
  readonly standaloneSection: ResolvedStandaloneSection;
}

export const HOME_SERVICES_HEADING = "松本で、何をしたいですか？";
export const HOME_SERVICES_DESCRIPTION =
  "目的や利用シーンから、すぐに使えるミニサービスを選べます。";

export const PURPOSE_ENTRY_SPECS: readonly PurposeEntrySpec[] = [
  {
    id: "live-and-commute",
    title: "松本で暮らす・通う",
    scene:
      "市内や近隣に住む人、通勤・通学する人。仕事や外出の帰りの足や、日常で使えるお風呂を調べたい。",
    services: [
      {
        serviceId: "last-bus",
        sceneDescription:
          "仕事や外出の帰りに間に合う終バスを、停留所別・現在地から確認",
      },
      {
        serviceId: "sentou",
        sceneDescription:
          "日常で使える街の銭湯や日帰り温泉の営業時間・今日これから入れるかを検索",
      },
    ],
  },
  {
    id: "errands-without-car",
    title: "車を使わず通院・買い物に行く",
    scene:
      "病院・診療所やスーパーなどへ、日中にバスと徒歩で往復したい人。行きに間に合う便と用事のあとの帰り便をまとめて確認したい。",
    services: [
      {
        serviceId: "daytime-bus",
        sceneDescription:
          "出発停留所・日付・到着希望時刻と帰りの目安時刻から、乗換えなしの往路・復路と最寄り停留所を確認（初版12路線・9施設）",
      },
    ],
  },
  {
    id: "study-and-work",
    title: "外で勉強・仕事をする",
    scene:
      "学生、出張者、リモートワーカー。空き時間にWi-Fiが使える場所を探したい。",
    services: [
      {
        serviceId: "free-wifi",
        sceneDescription:
          "PC作業や勉強に使える無料Wi-Fiスポットを、今開館中かどうかや現在地から検索",
      },
    ],
  },
  {
    id: "explore-town",
    title: "松本の街を旅する",
    scene:
      "日帰り・宿泊で城下町を訪れる人。松本城に行く日を選び、立ち寄り先や帰りの足を調べたい。",
    services: [
      {
        serviceId: "matsumoto-castle",
        sceneDescription:
          "イベントや祝日・月別傾向から、混雑を避けやすい訪問日と開場時間をチェック",
      },
      {
        serviceId: "sentou",
        sceneDescription:
          "街歩きのあとにひと風呂浴びられる、一般利用可能な銭湯・温泉をさがす",
      },
      {
        serviceId: "last-bus",
        sceneDescription:
          "観光や散策のあとに乗れる、松本駅や街なか発着の終バスを確認",
      },
    ],
  },
  {
    id: "head-to-mountains",
    title: "松本から山へ行く",
    scene:
      "初めて山小屋に泊まる人や、北アルプス・乗鞍・美ヶ原の山行を計画する人。",
    services: [
      {
        serviceId: "yamagoya",
        sceneDescription:
          "北アルプス・乗鞍・美ヶ原の山小屋を、体力・難易度・標高・最寄りバス時刻で比較",
      },
      {
        serviceId: "sentou",
        sceneDescription:
          "下山後に入れるお風呂や日帰り温泉を、エリアや最終受付時刻からさがす",
      },
    ],
  },
  {
    id: "understand-with-data",
    title: "松本をデータで知る",
    scene: "探究学習、地域活動、事業の下調べで、街の変化を数字で見たい人。",
    services: [
      {
        serviceId: "population",
        sceneDescription:
          "年代別・男女別の人口構成や2017年からの変化をピラミッドと推移グラフで確認",
      },
      {
        serviceId: "library-usage",
        sceneDescription:
          "蔵書数・登録者数・貸出冊数の長期推移や全11館の比較をグラフで確認",
      },
    ],
  },
  {
    id: "go-out-with-kids",
    title: "子どもと出かける",
    scene:
      "乳幼児〜小学生の子どもと市内で過ごす家族。雨の日でも行ける屋内施設や、晴れの日に遊べる公園を年齢・利用条件から探したい。",
    services: [
      {
        serviceId: "oyako-odekake",
        sceneDescription:
          "児童館・児童センター、こどもプラザ、公園をエリア・屋内／屋外・対象年齢・予約要否から検索",
      },
    ],
  },
  {
    id: "find-a-place-to-live",
    title: "松本で住む場所を探す",
    scene:
      "移住、転勤、進学などで松本に住む場所を検討している人。自分の年代や目的に合う候補地区や、車なしで暮らせるかをデータで確かめたい。",
    services: [
      {
        serviceId: "car-free-check",
        sceneDescription:
          "5つの質問に答えるだけで、バスの本数・帰り終バス・日曜運行の時刻表データから車なし生活にマッチ率が高い地区を診断",
      },
      {
        serviceId: "area-compare",
        sceneDescription:
          "年代や暮らし方の目的別（7タイプ）におすすめの地区を紹介。気になる地区をタップして駅・バス、公共施設、人口構成、ハザードマップを確認",
      },
    ],
  },
];

export const STANDALONE_WEATHER_SPEC: StandaloneSectionSpec = {
  heading: "今日の松本を、過去と比べる",
  intro:
    "今日の松本は例年と比べてどう違うかを、過去の観測記録から確かめられます。",
  service: {
    serviceId: "matsumoto-weather-history",
    sceneDescription:
      "1年前・5年前・10年前の今日に松本で観測された最低気温と最高気温を並べて確認",
  },
};

function resolveServiceLink(
  spec: PurposeServiceSpec,
  serviceById: ReadonlyMap<string, ServiceMeta>,
): ResolvedServiceLink {
  const service = serviceById.get(spec.serviceId);
  if (!service) {
    throw new Error(
      `Service "${spec.serviceId}" referenced in home navigation was not found among published services`,
    );
  }
  return {
    service,
    sceneDescription: spec.sceneDescription,
  };
}

/**
 * Resolves the top page's 8 purpose-based entries and standalone weather comparison
 * against active (`published` or `beta`) services from the `services` collection.
 */
export function resolveHomeNavigation(
  services: readonly ServiceMeta[],
): HomeNavigation {
  const serviceById = new Map<string, ServiceMeta>();
  for (const service of services) {
    if (service.status === "published" || service.status === "beta") {
      serviceById.set(service.id, service);
    }
  }

  const entries: ResolvedPurposeEntry[] = PURPOSE_ENTRY_SPECS.map(
    (entry, index) => ({
      id: entry.id,
      order: index + 1,
      title: entry.title,
      scene: entry.scene,
      services: entry.services.map((spec) =>
        resolveServiceLink(spec, serviceById),
      ),
    }),
  );

  const standaloneSection: ResolvedStandaloneSection = {
    heading: STANDALONE_WEATHER_SPEC.heading,
    intro: STANDALONE_WEATHER_SPEC.intro,
    item: resolveServiceLink(STANDALONE_WEATHER_SPEC.service, serviceById),
  };

  return {
    sectionHeading: HOME_SERVICES_HEADING,
    sectionDescription: HOME_SERVICES_DESCRIPTION,
    entries,
    standaloneSection,
  };
}

/**
 * Collects the deduplicated list of service IDs reachable from the resolved home navigation.
 */
export function collectReachableServiceIds(
  navigation: HomeNavigation,
): string[] {
  const ids = new Set<string>();
  for (const entry of navigation.entries) {
    for (const item of entry.services) {
      ids.add(item.service.id);
    }
  }
  ids.add(navigation.standaloneSection.item.service.id);
  return [...ids];
}
