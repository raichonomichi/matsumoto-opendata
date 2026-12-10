import { getDistrictLandmark } from "./area-compare-landmarks";
import type {
  AreaCompareDataset,
  DistrictAreaReference,
  DistrictBusStop,
  DistrictOfficialLinks,
  DistrictPopulation,
  DistrictRecord,
  DistrictStation,
  FacilitySummary,
} from "./area-compare-schema";

export type AreaGuideGroupId = "lifestage" | "purpose";

export interface AreaGuideRelatedService {
  readonly href: string;
  readonly label: string;
}

export interface AreaGuideRecommendationSpec {
  readonly districtId: string;
  readonly shortTag: string;
  readonly reason: string;
}

export interface AreaGuideCategorySpec {
  readonly id: string;
  readonly order: number;
  readonly emoji: string;
  readonly group: AreaGuideGroupId;
  readonly groupLabel: string;
  readonly title: string;
  readonly lead: string;
  readonly checkTip: string;
  readonly relatedService: AreaGuideRelatedService | null;
  readonly recommendations: readonly AreaGuideRecommendationSpec[];
}

export interface ResolvedDistrictDetail {
  readonly stations: readonly DistrictStation[];
  readonly railCoverageNote: string | null;
  readonly busStopCount: number;
  readonly busRouteCount: number;
  readonly busRoutes: readonly string[];
  readonly topBusStops: readonly DistrictBusStop[];
  readonly busCoverageNote: string | null;
  readonly schools: readonly FacilitySummary[];
  readonly elementarySchoolCount: number;
  readonly juniorHighSchoolCount: number;
  readonly libraries: readonly FacilitySummary[];
  readonly kominkan: readonly FacilitySummary[];
  readonly welfarePlazas: readonly FacilitySummary[];
  readonly branchOffices: readonly FacilitySummary[];
  readonly childCenters: readonly FacilitySummary[];
  readonly culturalSports: readonly FacilitySummary[];
  readonly parksCount: number;
  readonly parksSample: readonly string[];
  readonly population: DistrictPopulation;
  readonly areaReference: DistrictAreaReference;
  readonly officialLinks: DistrictOfficialLinks;
  readonly migrationPortalArea: DistrictRecord["migrationPortalArea"];
}

export interface ResolvedRecommendation {
  readonly district: DistrictRecord;
  readonly emoji: string;
  readonly landmark: string;
  readonly shortTag: string;
  readonly reason: string;
  readonly cues: readonly string[];
  readonly detail: ResolvedDistrictDetail;
}

export interface ResolvedAreaGuideCategory {
  readonly id: string;
  readonly order: number;
  readonly emoji: string;
  readonly group: AreaGuideGroupId;
  readonly groupLabel: string;
  readonly title: string;
  readonly lead: string;
  readonly checkTip: string;
  readonly relatedService: AreaGuideRelatedService | null;
  readonly recommendations: readonly ResolvedRecommendation[];
}

export interface AreaGuideView {
  readonly periods: AreaCompareDataset["periods"];
  readonly officialLinks: AreaCompareDataset["officialLinks"];
  readonly coverageNotes: AreaCompareDataset["coverageNotes"];
  readonly categories: readonly ResolvedAreaGuideCategory[];
  readonly lifestageCategories: readonly ResolvedAreaGuideCategory[];
  readonly purposeCategories: readonly ResolvedAreaGuideCategory[];
}

/**
 * 整数を日本語ロケールの桁区切り表記へ整形する。
 */
export function formatIntJa(value: number): string {
  return value.toLocaleString("ja-JP");
}

export const DISTRICT_GUIDE_EMOJIS: Readonly<Record<string, string>> = {
  daiichi: "🚉",
  joto: "🎓",
  shonan: "🛍️",
  kamada: "🌳",
  shonai: "🚌",
  johoku: "📚",
  shimauchi: "🌱",
  hata: "🚆",
  azusagawa: "🏞️",
  daini: "🎭",
  chuo: "🏯",
  hongo: "♨️",
  shiga: "🌾",
  azumi: "⛰️",
  nagawa: "🌲",
  satoyamabe: "🏛️",
  daisan: "🎨",
  yoshikawa: "🚈",
};

export const AREA_GUIDE_CATEGORY_SPECS: readonly AreaGuideCategorySpec[] = [
  {
    id: "car-free-single",
    order: 1,
    emoji: "🚃",
    group: "lifestage",
    groupLabel: "年代・ライフステージで探す",
    title: "車なしで便利に暮らしたい人（単身・学生・転勤）",
    lead: "駅やバス路線への近さ、徒歩・自転車での動きやすさを重視したい単身者・学生・転勤者向けの候補地区です。",
    checkTip:
      "実際の通勤・通学時間帯の電車やバスの本数、最寄り駅・停留所から物件までの街灯や歩道を現地で確認しましょう。",
    relatedService: {
      href: "/last-bus/",
      label: "停留所ごとの終バス時刻を調べる（/last-bus/） →",
    },
    recommendations: [
      {
        districtId: "daiichi",
        shortTag: "JR・私鉄ターミナル",
        reason:
          "松本駅（3路線乗り入れ）とバスターミナルが集中し、県内外への出張・帰省や市内バス移動の起点にしやすい中心地区。1世帯あたり人数が小さく単身・少人数世帯の傾向が見られます。",
      },
      {
        districtId: "joto",
        shortTag: "大学近接・バス路線",
        reason:
          "信州大学周辺から街なかへかけて複数系統のバスが通り、通学や中心部への自転車移動と両立しやすい環境です。1世帯あたり人数が小さく単身・少人数世帯の割合が高めです。",
      },
      {
        districtId: "shonan",
        shortTag: "南松本駅・生活施設近接",
        reason:
          "JR篠ノ井線・南松本駅があり、市立南部図書館や児童センター、商業施設周辺のバス停も揃うため、鉄道と自転車を組み合わせて暮らしやすい地区です。",
      },
    ],
  },
  {
    id: "urban-family",
    order: 2,
    emoji: "🏫",
    group: "lifestage",
    groupLabel: "年代・ライフステージで探す",
    title: "街なかで便利に子育てしたいファミリー",
    lead: "学校・図書館・公園への近さと街なかの生活利便性を両立したい子育て世帯向けの候補地区です。",
    checkTip:
      "市立小中学校は同じ地区内でも町会ごとに通学指定校が定められています。候補物件の住所ごとの指定校と通学路を必ず確認しましょう。",
    relatedService: {
      href: "/oyako-odekake/",
      label: "親子で遊べる施設・公園を探す（/oyako-odekake/） →",
    },
    recommendations: [
      {
        districtId: "kamada",
        shortTag: "西松本駅・公園と学校充実",
        reason:
          "上高地線・西松本駅を擁し、地区内に小中学校・市立図書館・複数の児童センター・多くの公園が揃います。中心部のなかで年少人口・生産年齢人口の割合が高い住宅エリアです。",
      },
      {
        districtId: "shonai",
        shortTag: "バス網・屋内プールと公園",
        reason:
          "複数系統のバス路線に加え、複数の小中学校、屋内プール・体育館・児童センター・公園がバランスよく配置され、子育てと通勤を両立しやすい中心部南側の住宅地区です。",
      },
      {
        districtId: "johoku",
        shortTag: "中央図書館・文教環境",
        reason:
          "市立中央図書館や開智小学校、国宝旧開智学校校舎周辺をはじめ公園や市民プールなどが集まり、落ち着いた文教・住宅環境で子育てをしたい世帯に向く地区です。",
      },
    ],
  },
  {
    id: "suburban-family",
    order: 3,
    emoji: "🏡",
    group: "lifestage",
    groupLabel: "年代・ライフステージで探す",
    title: "郊外でのびのび子育てしたいファミリー",
    lead: "中心部よりゆとりのある住環境や北アルプスの眺望を身近に感じながら暮らしたい子育て世帯向けの候補地区です。",
    checkTip:
      "車移動が中心になる場合は、買い物先や送迎動線、冬の積雪・路面凍結時の道路状況もあわせて確認しておくと安心です。",
    relatedService: {
      href: "/oyako-odekake/",
      label: "親子で遊べる施設・公園を探す（/oyako-odekake/） →",
    },
    recommendations: [
      {
        districtId: "shimauchi",
        shortTag: "大糸線2駅・年少割合高め",
        reason:
          "JR大糸線の島内駅・島高松駅があり松本駅へも出やすく、小中学校・図書館・児童センター・音楽文化ホール・多くの公園が揃います。0〜14歳割合が市内で高めな地区です。",
      },
      {
        districtId: "hata",
        shortTag: "上高地線沿線・支所完備",
        reason:
          "上高地線の複数駅が通る西部拠点。波田支所・図書館・小中学校・文化センター・運動公園などが地区内に揃い、郊外ながら地域の機能がまとまっています。",
      },
      {
        districtId: "azusagawa",
        shortTag: "広い扇状地・世帯人数多め",
        reason:
          "北アルプスを望む扇状地に広がり、1世帯あたり平均人数が多くファミリー層の暮らしが根づく地区です。支所・図書館・小中学校・児童センター・公園が揃っています。",
      },
    ],
  },
  {
    id: "senior-second-life",
    order: 4,
    emoji: "🍵",
    group: "lifestage",
    groupLabel: "年代・ライフステージで探す",
    title: "セカンドライフ・将来も安心して暮らしたいシニア世代",
    lead: "将来の車なし生活も見据え、バス網や福祉・文化施設、日常の過ごしやすさを重視したい世代向けの候補地区です。",
    checkTip:
      "福祉ひろばや公民館の活動、最寄りバス停から自宅・医療機関までの坂道や歩道の歩きやすさを現地で確かめておきましょう。",
    relatedService: {
      href: "/daytime-bus/",
      label: "日中の通院・買い物バスを調べる（/daytime-bus/） →",
    },
    recommendations: [
      {
        districtId: "daini",
        shortTag: "芸術館・医療近接・バス集中",
        reason:
          "まつもと市民芸術館や医療施設周辺の停留所を擁し、多系統のバスが集まる中心地区。65歳以上の割合も高く、徒歩やバスで文化・医療にアクセスしやすい環境です。",
      },
      {
        districtId: "chuo",
        shortTag: "市役所・松本城・バス網",
        reason:
          "市役所本庁舎や市立博物館、松本城公園があり、大名町・市役所前など多系統のバスが経由します。行政手続きや公園の散策を日常に組み込みやすい地区です。",
      },
      {
        districtId: "hongo",
        shortTag: "温泉地・福祉ひろば2箇所",
        reason:
          "浅間温泉を抱える落ち着いた住環境で、複数のバス系統と本郷図書館、地区内に2箇所の福祉ひろばを備えています。郊外のゆとりと暮らしの安心感を両立できます。",
      },
    ],
  },
  {
    id: "nature-mountain",
    order: 5,
    emoji: "🏔️",
    group: "purpose",
    groupLabel: "暮らし方の目的で探す",
    title: "自然・里山・山のそばで暮らしたい人",
    lead: "里山での田舎暮らしや畑、北アルプス・乗鞍周辺の山岳環境を身近にした暮らしを目指す人向けの候補地区です。",
    checkTip:
      "山間・高原エリアは地区面積が広く、冬期の積雪・路面凍結・買い物距離や、地区ごとのハザードマップ（土砂・洪水）とバス便数を必ず確認しましょう。",
    relatedService: {
      href: "/yamagoya/",
      label: "松本周辺の山小屋・登山拠点を見る（/yamagoya/） →",
    },
    recommendations: [
      {
        districtId: "shiga",
        shortTag: "里山暮らし・四賀支所",
        reason:
          "広大な里山に集落が点在し、人口密度が低く静かな環境です。四賀支所や四賀化石館、地域のバス停網を備え、自然に近い暮らしや移住先の候補として選ばれるエリアです。",
      },
      {
        districtId: "azumi",
        shortTag: "上高地・乗鞍を抱く山岳地帯",
        reason:
          "市内最大の面積を持ち、上高地・乗鞍高原方面を抱える山岳エリア。安曇支所や資料館、小中学校があり、山の仕事やアウトドアを暮らしの中心にしたい人に向く地域です。",
      },
      {
        districtId: "nagawa",
        shortTag: "高原・少人数コミュニティ",
        reason:
          "豊かな山林と高原に囲まれ、世帯数もコンパクトな山間地域です。奈川支所や文化センター夢の森があり、四季の自然の変化を間近に感じる暮らしに向いています。",
      },
    ],
  },
  {
    id: "onsen-culture",
    order: 6,
    emoji: "♨️",
    group: "purpose",
    groupLabel: "暮らし方の目的で探す",
    title: "温泉や文化を身近に楽しみたい人",
    lead: "日常的にお風呂・温泉を楽しんだり、美術館・博物館・歴史ある街並みや図書館のそばで暮らしたい人向けの候補地区です。",
    checkTip:
      "お目当ての温泉施設や文化施設の休館日・営業時間、自宅候補からバスや徒歩での通いやすさをあわせて確認しましょう。",
    relatedService: {
      href: "/sentou/",
      label: "銭湯・日帰り温泉の営業情報をさがす（/sentou/） →",
    },
    recommendations: [
      {
        districtId: "hongo",
        shortTag: "浅間温泉・文化スポーツ拠点",
        reason:
          "歴史ある浅間温泉の街並みに加え、浅間温泉文化センターや本郷図書館、運動施設が揃うエリア。多系統のバスで街なかへも出やすく、温泉を日常に取り入れやすい地区です。",
      },
      {
        districtId: "satoyamabe",
        shortTag: "民芸館・美ヶ原温泉方面",
        reason:
          "松本民芸館や旧山辺学校校舎などの文化施設があり、美ヶ原温泉方面へ向かうバス路線も通る落ち着いた周辺地区。歴史的な風情と東側の山並みを感じながら暮らせます。",
      },
      {
        districtId: "daisan",
        shortTag: "美術館・あがたの森エリア",
        reason:
          "松本市美術館、あがたの森文化会館・図書館・公園、旧制高等学校記念館が集まる文化ゾーン。緑豊かな公園とアート・読書を日常の散歩圏内で楽しめます。",
      },
    ],
  },
  {
    id: "dual-base-remote",
    order: 7,
    emoji: "💻",
    group: "purpose",
    groupLabel: "暮らし方の目的で探す",
    title: "二拠点・リモートワークで暮らしたい人",
    lead: "東京・名古屋方面との往復や、市内のワークスペース・図書館を活用しながら柔軟に働きたい人向けの候補地区です。",
    checkTip:
      "特急や高速バスの発着時刻、物件のインターネット回線条件、図書館や公衆Wi-Fi施設の開館曜日・時間を事前に確認しておくと安心です。",
    relatedService: {
      href: "/free-wifi/",
      label: "市内の無料Wi-Fi・作業場所を探す（/free-wifi/） →",
    },
    recommendations: [
      {
        districtId: "daiichi",
        shortTag: "駅直結・広域移動の起点",
        reason:
          "特急列車が発着する松本駅とバスターミナルが地区内にあり、首都圏・中京圏との二拠点移動に好都合です。駅周辺の作業場所や公民館などにもアクセスしやすい拠点です。",
      },
      {
        districtId: "chuo",
        shortTag: "街なか拠点・ワーク環境",
        reason:
          "市役所や松本城周辺の街なかエリアで、多系統のバスが通り公衆Wi-Fiスポットや文化施設にも恵まれています。職住近接で徒歩圏中心に動きたい人に向きます。",
      },
      {
        districtId: "yoshikawa",
        shortTag: "篠ノ井線2駅・生産年齢高め",
        reason:
          "JR篠ノ井線の平田駅・村井駅の2駅があり、松本駅方面にも塩尻方面にも出やすい南部エリア。生産年齢人口の割合が高く、公園も多く整った暮らしやすい郊外です。",
      },
    ],
  },
];

function buildStationCue(d: DistrictRecord): string {
  const stations = d.transit.stations;
  if (stations.length === 0) {
    if (d.transit.busRouteCount > 0) {
      return `バス ${d.transit.busRouteCount}系統・${d.transit.busStopCount}停留所`;
    }
    return "駅なし・対象バス停なし";
  }
  const names =
    stations.length > 3
      ? `${stations
          .slice(0, 3)
          .map((s) => `${s.name}駅`)
          .join("・")} ほか（全${stations.length}駅）`
      : stations.map((s) => `${s.name}駅`).join("・");
  return d.transit.busRouteCount > 0
    ? `${names} ／ バス${d.transit.busRouteCount}系統`
    : names;
}

function buildFacilityCue(d: DistrictRecord): string {
  const parts: string[] = [];
  if (d.facilities.items.libraries.length > 0) {
    parts.push(d.facilities.items.libraries.map((f) => f.name).join("・"));
  }
  if (d.facilities.items.branchOffices.length > 0) {
    parts.push(d.facilities.items.branchOffices[0]?.name ?? "");
  }
  const schoolCount =
    d.facilities.counts.elementarySchools +
    d.facilities.counts.juniorHighSchools;
  if (schoolCount > 0) {
    parts.push(`小中学校 ${schoolCount}校`);
  }
  if (d.facilities.counts.parks > 0) {
    parts.push(`公園 ${d.facilities.counts.parks}箇所`);
  }
  if (parts.length === 0 && d.facilities.items.kominkan.length > 0) {
    parts.push(d.facilities.items.kominkan[0]?.name ?? "");
  }
  return parts.filter(Boolean).slice(0, 3).join(" ／ ");
}

function buildDemographicCue(categoryId: string, d: DistrictRecord): string {
  const { ageGroups, avgHouseholdSize, total } = d.population;
  if (categoryId === "car-free-single") {
    return `人口 ${formatIntJa(total)}人 ／ 平均世帯人員 ${avgHouseholdSize.toFixed(2)}人`;
  }
  if (categoryId === "urban-family" || categoryId === "suburban-family") {
    return `0〜14歳 ${ageGroups.youthPct.toFixed(1)}% ／ 平均世帯 ${avgHouseholdSize.toFixed(2)}人`;
  }
  if (categoryId === "senior-second-life") {
    return `65歳以上 ${ageGroups.elderlyPct.toFixed(1)}% ／ 福祉ひろば ${d.facilities.counts.welfarePlazas}箇所`;
  }
  if (
    categoryId === "nature-mountain" &&
    d.areaReference.densityPerKm2 !== null
  ) {
    return `密度 ${d.areaReference.densityPerKm2.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}人/km² ／ 65歳以上 ${ageGroups.elderlyPct.toFixed(1)}%`;
  }
  if (categoryId === "onsen-culture") {
    return `文化・スポーツ施設 ${d.facilities.counts.culturalMuseums + d.facilities.counts.sportsFacilities}件 ／ 人口 ${formatIntJa(total)}人`;
  }
  return `15〜64歳 ${ageGroups.workingPct.toFixed(1)}% ／ 人口 ${formatIntJa(total)}人`;
}

function buildDistrictCues(categoryId: string, d: DistrictRecord): string[] {
  return [
    buildStationCue(d),
    buildFacilityCue(d),
    buildDemographicCue(categoryId, d),
  ].filter((cue) => cue.length > 0);
}

function buildDistrictDetail(d: DistrictRecord): ResolvedDistrictDetail {
  const childCenters = d.facilities.items.culturalSports.filter(
    (item) => item.category === "児童館・児童センター",
  );
  const culturalSports = d.facilities.items.culturalSports.filter(
    (item) => item.category !== "児童館・児童センター",
  );

  return {
    stations: d.transit.stations,
    railCoverageNote: d.transit.railCoverageNote,
    busStopCount: d.transit.busStopCount,
    busRouteCount: d.transit.busRouteCount,
    busRoutes: d.transit.busRoutes,
    topBusStops: d.transit.busStops.slice(0, 8),
    busCoverageNote: d.transit.busCoverageNote,
    schools: d.facilities.items.schools,
    elementarySchoolCount: d.facilities.counts.elementarySchools,
    juniorHighSchoolCount: d.facilities.counts.juniorHighSchools,
    libraries: d.facilities.items.libraries,
    kominkan: d.facilities.items.kominkan,
    welfarePlazas: d.facilities.items.welfarePlazas,
    branchOffices: d.facilities.items.branchOffices,
    childCenters,
    culturalSports,
    parksCount: d.facilities.counts.parks,
    parksSample: d.facilities.items.parksSample,
    population: d.population,
    areaReference: d.areaReference,
    officialLinks: d.officialLinks,
    migrationPortalArea: d.migrationPortalArea,
  };
}

/**
 * 7区分のおすすめ地区ガイド用のビューモデルをデータセットから構築する。
 */
export function buildAreaGuideView(
  dataset: AreaCompareDataset,
  specs: readonly AreaGuideCategorySpec[] = AREA_GUIDE_CATEGORY_SPECS,
): AreaGuideView {
  const byId = new Map(dataset.districts.map((d) => [d.id, d]));

  const categories: ResolvedAreaGuideCategory[] = specs.map((spec) => {
    const seenInCategory = new Set<string>();
    const recommendations: ResolvedRecommendation[] = spec.recommendations.map(
      (rec) => {
        if (seenInCategory.has(rec.districtId)) {
          throw new Error(
            `Duplicate districtId "${rec.districtId}" in guide category "${spec.id}"`,
          );
        }
        seenInCategory.add(rec.districtId);

        const district = byId.get(rec.districtId);
        if (!district) {
          throw new Error(
            `Unknown districtId "${rec.districtId}" referenced in guide category "${spec.id}"`,
          );
        }

        const emoji = DISTRICT_GUIDE_EMOJIS[district.id];
        if (!emoji) {
          throw new Error(
            `Unknown emoji for districtId "${district.id}" referenced in guide category "${spec.id}"`,
          );
        }

        return {
          district,
          emoji,
          landmark: getDistrictLandmark(district.id),
          shortTag: rec.shortTag,
          reason: rec.reason,
          cues: buildDistrictCues(spec.id, district),
          detail: buildDistrictDetail(district),
        };
      },
    );

    return {
      id: spec.id,
      order: spec.order,
      emoji: spec.emoji,
      group: spec.group,
      groupLabel: spec.groupLabel,
      title: spec.title,
      lead: spec.lead,
      checkTip: spec.checkTip,
      relatedService: spec.relatedService,
      recommendations,
    };
  });

  return {
    periods: dataset.periods,
    officialLinks: dataset.officialLinks,
    coverageNotes: dataset.coverageNotes,
    categories,
    lifestageCategories: categories.filter((c) => c.group === "lifestage"),
    purposeCategories: categories.filter((c) => c.group === "purpose"),
  };
}
