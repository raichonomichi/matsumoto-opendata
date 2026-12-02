import type {
  AreaCategoryId,
  AreaCompareDataset,
  DistrictRecord,
} from "./area-compare-schema";

export const DEFAULT_DISTRICT_A_ID = "daiichi";
export const DEFAULT_DISTRICT_B_ID = "hata";

export type AreaTypeFilter = "all" | AreaCategoryId;

export type CellAvailability = "available" | "zero" | "missing";

export interface ComparisonCell {
  readonly primary: string;
  readonly secondary: string | null;
  readonly availability: CellAvailability;
  readonly periodLabel: string;
  readonly note: string | null;
}

export interface ComparisonMetricRow {
  readonly id: string;
  readonly label: string;
  readonly definitionNote: string;
  readonly periodLabel: string;
  readonly cellA: ComparisonCell;
  readonly cellB: ComparisonCell;
  readonly neutralDiff: string | null;
}

export interface AreaComparisonView {
  readonly districtA: DistrictRecord;
  readonly districtB: DistrictRecord;
  readonly isSameDistrict: boolean;
  readonly populationRows: readonly ComparisonMetricRow[];
  readonly transitRows: readonly ComparisonMetricRow[];
  readonly facilityRows: readonly ComparisonMetricRow[];
  readonly areaDensityComparable: boolean;
  readonly cautions: readonly string[];
}

export function formatIntJa(value: number): string {
  return value.toLocaleString("ja-JP");
}

export function formatSignedIntDiff(
  a: number,
  b: number,
  unit: string,
): string {
  const diff = a - b;
  if (diff === 0) return `差なし（0${unit}）`;
  const sign = diff > 0 ? "+" : "-";
  return `AとBの差: ${sign}${formatIntJa(Math.abs(diff))}${unit}`;
}

export function formatSignedPointDiff(a: number, b: number): string {
  const diff = Math.round((a - b) * 10) / 10;
  if (diff === 0) return "差なし（0.0pt）";
  const sign = diff > 0 ? "+" : "-";
  return `AとBの差: ${sign}${Math.abs(diff).toFixed(1)}pt`;
}

/**
 * 地区区分フィルタ・キーワード検索に一致する地区一覧を返す。
 */
export function filterDistricts(
  districts: readonly DistrictRecord[],
  areaFilter: AreaTypeFilter,
  query: string,
): DistrictRecord[] {
  const q = query.trim().normalize("NFKC").toLowerCase();
  return districts.filter((d) => {
    if (areaFilter !== "all" && d.areaType !== areaFilter) {
      return false;
    }
    if (!q) return true;

    const haystacks: string[] = [
      d.name,
      d.displayName,
      d.blockName,
      d.areaTypeLabel,
      ...d.population.chokaiNames,
      ...d.transit.stations.map((s) => s.name),
      ...d.transit.busStops.slice(0, 30).map((b) => b.name),
      ...d.facilities.items.libraries.map((f) => f.name),
      ...d.facilities.items.kominkan.map((f) => f.name),
      ...d.facilities.items.schools.map((f) => f.name),
    ];
    return haystacks.some((h) => h.normalize("NFKC").toLowerCase().includes(q));
  });
}

/**
 * URLクエリ文字列から比較対象地区ID（a, b）を復元する。
 */
export function parseAreaCompareQuery(search: string): {
  districtAId: string | null;
  districtBId: string | null;
} {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const a = params.get("a")?.trim() || null;
  const b = params.get("b")?.trim() || null;
  return { districtAId: a, districtBId: b };
}

/**
 * 選択された2地区IDを URL クエリ文字列（例: `?a=daiichi&b=hata`）へ正規化する。
 */
export function buildAreaCompareQuery(
  districtAId: string,
  districtBId: string,
): string {
  const params = new URLSearchParams();
  params.set("a", districtAId);
  params.set("b", districtBId);
  return `?${params.toString()}`;
}

/**
 * 指定IDから有効な2地区ペアを解決する（未指定・不正ID時は規定の中心部×郊外ペアへフォールバック）。
 */
export function resolveSelectedDistrictPair(
  dataset: AreaCompareDataset,
  rawAId?: string | null,
  rawBId?: string | null,
): {
  districtA: DistrictRecord;
  districtB: DistrictRecord;
  isSameDistrict: boolean;
} {
  const byId = new Map(dataset.districts.map((d) => [d.id, d]));
  const fallbackA = byId.get(DEFAULT_DISTRICT_A_ID) ?? dataset.districts[0];
  const fallbackB = byId.get(DEFAULT_DISTRICT_B_ID) ?? dataset.districts[1];
  if (!fallbackA || !fallbackB) {
    throw new Error("Dataset must contain at least 2 districts");
  }

  const districtA = (rawAId ? byId.get(rawAId) : undefined) ?? fallbackA;
  const districtB = (rawBId ? byId.get(rawBId) : undefined) ?? fallbackB;

  return {
    districtA,
    districtB,
    isSameDistrict: districtA.id === districtB.id,
  };
}

function buildAreaMetricCell(
  d: DistrictRecord,
  areaYearLabel: string,
): ComparisonCell {
  if (
    d.areaReference.status === "available" &&
    d.areaReference.areaKm2 !== null &&
    d.areaReference.densityPerKm2 !== null
  ) {
    return {
      primary: `${d.areaReference.areaKm2.toFixed(2)} km²`,
      secondary: `人口密度（参考）: ${d.areaReference.densityPerKm2.toLocaleString("ja-JP", { maximumFractionDigits: 1 })} 人/km²`,
      availability: "available",
      periodLabel: areaYearLabel,
      note: d.areaReference.note,
    };
  }

  return {
    primary: "個別面積 未公表（合算集計）",
    secondary: "人口密度: 算出不可（欠損）",
    availability: "missing",
    periodLabel: areaYearLabel,
    note: d.areaReference.note,
  };
}

/**
 * 2地区の横並び比較ビューモデルを構築する（ランキング・家賃推定なし、時点・欠損明示）。
 */
export function buildSideBySideComparison(
  dataset: AreaCompareDataset,
  rawAId?: string | null,
  rawBId?: string | null,
): AreaComparisonView {
  const { districtA, districtB, isSameDistrict } = resolveSelectedDistrictPair(
    dataset,
    rawAId,
    rawBId,
  );

  const popPeriod = `${dataset.periods.populationAsOf} 現在`;
  const areaPeriod = `面積 ${dataset.periods.areaAsOfYear}年参考 × 人口 ${dataset.periods.populationYm}`;
  const railPeriod = `鉄道 ${dataset.periods.railwayYear}`;
  const busPeriod = `GTFS-JP ${dataset.periods.gtfsValidFrom}〜`;
  const facPeriod = `公共施設 ${dataset.periods.facilitiesPublishedAt}公開`;

  const areaA = buildAreaMetricCell(districtA, areaPeriod);
  const areaB = buildAreaMetricCell(districtB, areaPeriod);
  const areaDensityComparable =
    districtA.areaReference.status === "available" &&
    districtB.areaReference.status === "available" &&
    districtA.areaReference.areaKm2 !== null &&
    districtB.areaReference.areaKm2 !== null;

  const populationRows: ComparisonMetricRow[] = [
    {
      id: "area-type",
      label: "地域区分・ブロック",
      definitionNote: "松本市「地域の掲示板」7ブロックおよび立地区分",
      periodLabel: "市公式区分",
      cellA: {
        primary: districtA.areaTypeLabel,
        secondary: districtA.blockName,
        availability: "available",
        periodLabel: "市公式区分",
        note: null,
      },
      cellB: {
        primary: districtB.areaTypeLabel,
        secondary: districtB.blockName,
        availability: "available",
        periodLabel: "市公式区分",
        note: null,
      },
      neutralDiff: null,
    },
    {
      id: "total-population",
      label: "総人口（住民基本台帳）",
      definitionNote: "外国人住民を含む住民基本台帳登録人口",
      periodLabel: popPeriod,
      cellA: {
        primary: `${formatIntJa(districtA.population.total)} 人`,
        secondary: `男 ${formatIntJa(districtA.population.male)}人 / 女 ${formatIntJa(districtA.population.female)}人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      cellB: {
        primary: `${formatIntJa(districtB.population.total)} 人`,
        secondary: `男 ${formatIntJa(districtB.population.male)}人 / 女 ${formatIntJa(districtB.population.female)}人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.population.total,
        districtB.population.total,
        "人",
      ),
    },
    {
      id: "households",
      label: "世帯数・平均世帯人員",
      definitionNote: "住民基本台帳の世帯数および1世帯あたり平均人数",
      periodLabel: popPeriod,
      cellA: {
        primary: `${formatIntJa(districtA.population.households)} 世帯`,
        secondary: `平均 ${districtA.population.avgHouseholdSize.toFixed(2)} 人/世帯（町会数 ${districtA.population.chokaiCount}）`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      cellB: {
        primary: `${formatIntJa(districtB.population.households)} 世帯`,
        secondary: `平均 ${districtB.population.avgHouseholdSize.toFixed(2)} 人/世帯（町会数 ${districtB.population.chokaiCount}）`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.population.households,
        districtB.population.households,
        "世帯",
      ),
    },
    {
      id: "age-youth",
      label: "年少人口（0〜14歳）",
      definitionNote: "地区別年齢別人口の0〜14歳合計と地区内割合",
      periodLabel: popPeriod,
      cellA: {
        primary: `${districtA.population.ageGroups.youthPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtA.population.ageGroups.youth0to14)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.population.ageGroups.youthPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtB.population.ageGroups.youth0to14)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      neutralDiff: formatSignedPointDiff(
        districtA.population.ageGroups.youthPct,
        districtB.population.ageGroups.youthPct,
      ),
    },
    {
      id: "age-working",
      label: "生産年齢人口（15〜64歳）",
      definitionNote: "地区別年齢別人口の15〜64歳合計と地区内割合",
      periodLabel: popPeriod,
      cellA: {
        primary: `${districtA.population.ageGroups.workingPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtA.population.ageGroups.working15to64)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.population.ageGroups.workingPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtB.population.ageGroups.working15to64)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      neutralDiff: formatSignedPointDiff(
        districtA.population.ageGroups.workingPct,
        districtB.population.ageGroups.workingPct,
      ),
    },
    {
      id: "age-elderly",
      label: "老年人口（65歳以上）",
      definitionNote: "地区別年齢別人口の65歳以上合計と地区内割合",
      periodLabel: popPeriod,
      cellA: {
        primary: `${districtA.population.ageGroups.elderlyPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtA.population.ageGroups.elderly65Plus)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.population.ageGroups.elderlyPct.toFixed(1)}%`,
        secondary: `${formatIntJa(districtB.population.ageGroups.elderly65Plus)} 人`,
        availability: "available",
        periodLabel: popPeriod,
        note: null,
      },
      neutralDiff: formatSignedPointDiff(
        districtA.population.ageGroups.elderlyPct,
        districtB.population.ageGroups.elderlyPct,
      ),
    },
    {
      id: "area-reference",
      label: "参考面積・人口密度（一部未公表）",
      definitionNote:
        "本庁管内13地区と旧寿3地区は市統計で合算集計のため個別値欠損",
      periodLabel: areaPeriod,
      cellA: areaA,
      cellB: areaB,
      neutralDiff: areaDensityComparable
        ? formatSignedIntDiff(
            Math.round(districtA.areaReference.densityPerKm2 ?? 0),
            Math.round(districtB.areaReference.densityPerKm2 ?? 0),
            "人/km²",
          )
        : "片方または双方が個別面積未公表のため単純比較不可",
    },
  ];

  const transitRows: ComparisonMetricRow[] = [
    {
      id: "railway-stations",
      label: "地区内の鉄道駅",
      definitionNote: "国土数値情報 N02-24（JR篠ノ井線・大糸線・上高地線）",
      periodLabel: railPeriod,
      cellA: {
        primary:
          districtA.transit.stations.length > 0
            ? `${districtA.transit.stations.length} 駅`
            : "0 駅（地区内に駅なし）",
        secondary:
          districtA.transit.stations.length > 0
            ? districtA.transit.stations
                .map((s) => `${s.name}（${s.lines.join("・")}）`)
                .join("、")
            : "隣接地区の駅やバス等を利用",
        availability:
          districtA.transit.stations.length > 0 ? "available" : "zero",
        periodLabel: railPeriod,
        note:
          districtA.transit.stations
            .map((s) => s.boundaryNote)
            .filter((n): n is string => n !== null)
            .join(" ") || districtA.transit.railCoverageNote,
      },
      cellB: {
        primary:
          districtB.transit.stations.length > 0
            ? `${districtB.transit.stations.length} 駅`
            : "0 駅（地区内に駅なし）",
        secondary:
          districtB.transit.stations.length > 0
            ? districtB.transit.stations
                .map((s) => `${s.name}（${s.lines.join("・")}）`)
                .join("、")
            : "隣接地区の駅やバス等を利用",
        availability:
          districtB.transit.stations.length > 0 ? "available" : "zero",
        periodLabel: railPeriod,
        note:
          districtB.transit.stations
            .map((s) => s.boundaryNote)
            .filter((n): n is string => n !== null)
            .join(" ") || districtB.transit.railCoverageNote,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.transit.stations.length,
        districtB.transit.stations.length,
        "駅",
      ),
    },
    {
      id: "bus-stops",
      label: "バス停・乗り入れ系統（GTFS-JP）",
      definitionNote:
        "ぐるっとまつもとバス34路線のみ収録（停留所有無と便数・利便性は別）",
      periodLabel: busPeriod,
      cellA: {
        primary:
          districtA.transit.busStopCount > 0
            ? `${formatIntJa(districtA.transit.busStopCount)} 停留所 / ${formatIntJa(districtA.transit.busRouteCount)} 系統`
            : "0 停留所（対象路線なし）",
        secondary:
          districtA.transit.busRoutes.length > 0
            ? districtA.transit.busRoutes.slice(0, 5).join("、") +
              (districtA.transit.busRoutes.length > 5
                ? ` ほか${districtA.transit.busRoutes.length - 5}系統`
                : "")
            : "GTFS-JP対象路線以外の民間バス・地域交通は別途要確認",
        availability: districtA.transit.busStopCount > 0 ? "available" : "zero",
        periodLabel: busPeriod,
        note: districtA.transit.busCoverageNote,
      },
      cellB: {
        primary:
          districtB.transit.busStopCount > 0
            ? `${formatIntJa(districtB.transit.busStopCount)} 停留所 / ${formatIntJa(districtB.transit.busRouteCount)} 系統`
            : "0 停留所（対象路線なし）",
        secondary:
          districtB.transit.busRoutes.length > 0
            ? districtB.transit.busRoutes.slice(0, 5).join("、") +
              (districtB.transit.busRoutes.length > 5
                ? ` ほか${districtB.transit.busRoutes.length - 5}系統`
                : "")
            : "GTFS-JP対象路線以外の民間バス・地域交通は別途要確認",
        availability: districtB.transit.busStopCount > 0 ? "available" : "zero",
        periodLabel: busPeriod,
        note: districtB.transit.busCoverageNote,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.transit.busStopCount,
        districtB.transit.busStopCount,
        "停留所",
      ),
    },
  ];

  const facilityRows: ComparisonMetricRow[] = [
    {
      id: "libraries",
      label: "市立図書館",
      definitionNote:
        "松本デジタルまっぷ公共施設データ「図書館」区分（全11館）",
      periodLabel: facPeriod,
      cellA: {
        primary: `${districtA.facilities.counts.libraries} 館`,
        secondary:
          districtA.facilities.items.libraries.length > 0
            ? districtA.facilities.items.libraries.map((f) => f.name).join("、")
            : "地区内に未設置（市内他館を利用可能）",
        availability:
          districtA.facilities.counts.libraries > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.facilities.counts.libraries} 館`,
        secondary:
          districtB.facilities.items.libraries.length > 0
            ? districtB.facilities.items.libraries.map((f) => f.name).join("、")
            : "地区内に未設置（市内他館を利用可能）",
        availability:
          districtB.facilities.counts.libraries > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.facilities.counts.libraries,
        districtB.facilities.counts.libraries,
        "館",
      ),
    },
    {
      id: "kominkan",
      label: "公民館",
      definitionNote: "地区公民館・農村環境改善センター等（LinkData補完含む）",
      periodLabel: facPeriod,
      cellA: {
        primary: `${districtA.facilities.counts.kominkan} 館`,
        secondary:
          districtA.facilities.items.kominkan.map((f) => f.name).join("、") ||
          "未掲載",
        availability:
          districtA.facilities.counts.kominkan > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.facilities.counts.kominkan} 館`,
        secondary:
          districtB.facilities.items.kominkan.map((f) => f.name).join("、") ||
          "未掲載",
        availability:
          districtB.facilities.counts.kominkan > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.facilities.counts.kominkan,
        districtB.facilities.counts.kominkan,
        "館",
      ),
    },
    {
      id: "welfare-plazas",
      label: "福祉ひろば",
      definitionNote: "地域の世代間交流・介護予防拠点「福祉ひろば」",
      periodLabel: facPeriod,
      cellA: {
        primary: `${districtA.facilities.counts.welfarePlazas} 箇所`,
        secondary:
          districtA.facilities.items.welfarePlazas
            .map((f) => f.name)
            .join("、") || "該当なし",
        availability:
          districtA.facilities.counts.welfarePlazas > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      cellB: {
        primary: `${districtB.facilities.counts.welfarePlazas} 箇所`,
        secondary:
          districtB.facilities.items.welfarePlazas
            .map((f) => f.name)
            .join("、") || "該当なし",
        availability:
          districtB.facilities.counts.welfarePlazas > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: null,
      },
      neutralDiff: formatSignedIntDiff(
        districtA.facilities.counts.welfarePlazas,
        districtB.facilities.counts.welfarePlazas,
        "箇所",
      ),
    },
    {
      id: "schools",
      label: "市立小学校・中学校（参考所在数）",
      definitionNote: "施設所在地の地域区分（通学区域は町会単位で指定）",
      periodLabel: facPeriod,
      cellA: {
        primary: `小学校 ${districtA.facilities.counts.elementarySchools} / 中学校 ${districtA.facilities.counts.juniorHighSchools}`,
        secondary:
          districtA.facilities.items.schools.length > 0
            ? districtA.facilities.items.schools.map((s) => s.name).join("、")
            : "地区内に所在校なし（他地区の通学区域に指定）",
        availability:
          districtA.facilities.items.schools.length > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: "実際の通学指定校は町会ごとに定められています。",
      },
      cellB: {
        primary: `小学校 ${districtB.facilities.counts.elementarySchools} / 中学校 ${districtB.facilities.counts.juniorHighSchools}`,
        secondary:
          districtB.facilities.items.schools.length > 0
            ? districtB.facilities.items.schools.map((s) => s.name).join("、")
            : "地区内に所在校なし（他地区の通学区域に指定）",
        availability:
          districtB.facilities.items.schools.length > 0 ? "available" : "zero",
        periodLabel: facPeriod,
        note: "実際の通学指定校は町会ごとに定められています。",
      },
      neutralDiff: null,
    },
    {
      id: "branch-and-parks",
      label: "庁舎・支所・文化スポーツ・公園",
      definitionNote:
        "市庁舎/支所・文化/博物館・体育施設・児童館・公園緑地の収録件数",
      periodLabel: facPeriod,
      cellA: {
        primary: `支所等 ${districtA.facilities.counts.branchOffices} / 公園 ${districtA.facilities.counts.parks}`,
        secondary: `文化・スポーツ・児童館 計 ${districtA.facilities.counts.culturalMuseums + districtA.facilities.counts.sportsFacilities + districtA.facilities.counts.childCenters} 件`,
        availability: "available",
        periodLabel: facPeriod,
        note: null,
      },
      cellB: {
        primary: `支所等 ${districtB.facilities.counts.branchOffices} / 公園 ${districtB.facilities.counts.parks}`,
        secondary: `文化・スポーツ・児童館 計 ${districtB.facilities.counts.culturalMuseums + districtB.facilities.counts.sportsFacilities + districtB.facilities.counts.childCenters} 件`,
        availability: "available",
        periodLabel: facPeriod,
        note: null,
      },
      neutralDiff: null,
    },
  ];

  const cautions: string[] = [
    "停留所・駅が地区内にあることと、運行便数や自宅からの徒歩距離は異なります。同じ地区内でも町会・番地により環境が大きく変わるため、地区内データだけで住所ごとの便利さを断定しないでください。",
    "バスデータは市公式 GTFS-JP（ぐるっとまつもとバス34路線）のみ収録しており、高速バス・アルピコ交通の一般路線/山岳シャトル・AIオンデマンドバス「のるーと松本」等は含まれません。",
    "本比較は事実に基づく情報整理であり、住みやすさの順位付け・総合スコア・家賃推定は一切行いません。",
  ];

  if (isSameDistrict) {
    cautions.unshift(
      `現在、候補Aと候補Bの両方に「${districtA.displayName}」が選ばれています。別の地区を選ぶと違いを比較できます。`,
    );
  }

  return {
    districtA,
    districtB,
    isSameDistrict,
    populationRows,
    transitRows,
    facilityRows,
    areaDensityComparable,
    cautions,
  };
}
