import { getDistrictLandmark } from "./area-compare-landmarks";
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
  readonly limitationNote: string | null;
  readonly periodLabel: string;
  readonly cellA: ComparisonCell;
  readonly cellB: ComparisonCell;
  readonly neutralDiff: string | null;
}

export interface ComparisonSummaryCell {
  readonly primary: string;
  readonly secondary: string;
  readonly availability: CellAvailability;
}

export interface ComparisonSummaryRow {
  readonly id: string;
  readonly label: string;
  readonly limitationNote: string;
  readonly cellA: ComparisonSummaryCell;
  readonly cellB: ComparisonSummaryCell;
}

export interface NextCheckItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly href?: string;
  readonly linkLabel?: string;
  readonly isExternal?: boolean;
}

export interface AreaComparisonView {
  readonly districtA: DistrictRecord;
  readonly districtB: DistrictRecord;
  readonly isSameDistrict: boolean;
  readonly summaryRows: readonly ComparisonSummaryRow[];
  readonly nextSteps: readonly NextCheckItem[];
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
 * 地区区分フィルタ・キーワード検索（駅名・町会名・目印・施設名）に一致する地区一覧を返す。
 */
export function filterDistricts(
  districts: readonly DistrictRecord[],
  areaFilter: AreaTypeFilter,
  query: string,
): DistrictRecord[] {
  const q = query.trim().normalize("NFKC").toLowerCase();
  const qCompact = q.replace(/\s+/g, "");
  return districts.filter((d) => {
    if (areaFilter !== "all" && d.areaType !== areaFilter) {
      return false;
    }
    if (!q) return true;

    const landmark = getDistrictLandmark(d.id);
    const haystacks: string[] = [
      d.name,
      d.displayName,
      d.blockName,
      d.areaTypeLabel,
      landmark,
      ...d.population.chokaiNames,
      ...d.transit.stations.map((s) => `${s.name}駅`),
      ...d.transit.busStops.slice(0, 30).map((b) => b.name),
      ...d.facilities.items.libraries.map((f) => f.name),
      ...d.facilities.items.kominkan.map((f) => f.name),
      ...d.facilities.items.schools.map((f) => f.name),
    ];
    return haystacks.some((h) => {
      const normalized = h.normalize("NFKC").toLowerCase();
      if (normalized.includes(q)) return true;
      return (
        qCompact.length > 0 && normalized.replace(/\s+/g, "").includes(qCompact)
      );
    });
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

function uniqueStationLines(d: DistrictRecord): string[] {
  return Array.from(new Set(d.transit.stations.flatMap((s) => s.lines)));
}

function formatStationNames(d: DistrictRecord): string {
  return d.transit.stations.map((s) => `${s.name}駅`).join("・");
}

function formatTopBusStopNames(d: DistrictRecord): string {
  const names = d.transit.busStops.slice(0, 3).map((s) => s.name);
  const suffix = d.transit.busStopCount > 3 ? " ほか" : "";
  return `${names.join("・")}${suffix}`;
}

function buildSummaryStationCell(d: DistrictRecord): ComparisonSummaryCell {
  if (d.transit.stations.length === 0) {
    return {
      primary: "地区内に駅なし",
      secondary: "0駅（隣接地区の駅やバスを確認）",
      availability: "zero",
    };
  }
  return {
    primary: formatStationNames(d),
    secondary: `${d.transit.stations.length}駅（${uniqueStationLines(d).join("・")}）`,
    availability: "available",
  };
}

function buildSummaryBusCell(d: DistrictRecord): ComparisonSummaryCell {
  if (d.transit.busStopCount === 0) {
    return {
      primary: "対象バス停なし",
      secondary: "0停留所（ぐるっとまつもとバス対象外・他交通を要確認）",
      availability: "zero",
    };
  }
  return {
    primary: formatTopBusStopNames(d),
    secondary: `${formatIntJa(d.transit.busStopCount)}停留所・${formatIntJa(d.transit.busRouteCount)}系統（ぐるっとまつもとバス）`,
    availability: "available",
  };
}

function buildSummarySchoolCell(d: DistrictRecord): ComparisonSummaryCell {
  const { schools } = d.facilities.items;
  if (schools.length === 0) {
    return {
      primary: "地区内に所在校なし",
      secondary: "小学校 0 / 中学校 0（通学先は町会ごとに指定）",
      availability: "zero",
    };
  }
  return {
    primary: schools.map((s) => s.name).join("・"),
    secondary: `小学校 ${d.facilities.counts.elementarySchools} / 中学校 ${d.facilities.counts.juniorHighSchools}`,
    availability: "available",
  };
}

function buildSummaryLibraryKominkanCell(
  d: DistrictRecord,
): ComparisonSummaryCell {
  const names = [
    ...d.facilities.items.libraries.map((f) => f.name),
    ...d.facilities.items.kominkan.map((f) => f.name),
  ];
  const { libraries, kominkan } = d.facilities.counts;
  if (names.length === 0) {
    return {
      primary: "地区内に該当施設なし",
      secondary: "図書館 0館・公民館 0館",
      availability: "zero",
    };
  }
  return {
    primary: names.join("・"),
    secondary:
      libraries > 0
        ? `図書館 ${libraries}館・公民館 ${kominkan}館`
        : `図書館なし（市内他館も利用可）・公民館 ${kominkan}館`,
    availability: "available",
  };
}

function buildSummaryDisasterCell(d: DistrictRecord): ComparisonSummaryCell {
  return {
    primary: `ハザードマップ（${d.officialLinks.hazardMapPdfs.length}種）・防災カルテPDF`,
    secondary: `下の「3. 防災情報」から${d.displayName}のPDFを確認`,
    availability: "available",
  };
}

function buildSummaryRows(
  districtA: DistrictRecord,
  districtB: DistrictRecord,
): ComparisonSummaryRow[] {
  return [
    {
      id: "summary-stations",
      label: "主な駅",
      limitationNote: "物件からの徒歩時間・運行本数までは分かりません",
      cellA: buildSummaryStationCell(districtA),
      cellB: buildSummaryStationCell(districtB),
    },
    {
      id: "summary-bus-stops",
      label: "主なバス停",
      limitationNote: "通勤時間帯の便数や物件からの距離までは分かりません",
      cellA: buildSummaryBusCell(districtA),
      cellB: buildSummaryBusCell(districtB),
    },
    {
      id: "summary-schools",
      label: "市立小中学校（地区内所在）",
      limitationNote: "物件の住所ごとの通学指定校までは分かりません",
      cellA: buildSummarySchoolCell(districtA),
      cellB: buildSummarySchoolCell(districtB),
    },
    {
      id: "summary-library-kominkan",
      label: "市立図書館・公民館",
      limitationNote: "自宅からの距離や開館時間は施設ごとに異なります",
      cellA: buildSummaryLibraryKominkanCell(districtA),
      cellB: buildSummaryLibraryKominkanCell(districtB),
    },
    {
      id: "summary-disaster",
      label: "防災情報（ハザード・防災カルテ）",
      limitationNote: "浸水・土砂リスクは物件の番地単位での確認が必要です",
      cellA: buildSummaryDisasterCell(districtA),
      cellB: buildSummaryDisasterCell(districtB),
    },
  ];
}

function buildWalkStepDetail(
  districtA: DistrictRecord,
  districtB: DistrictRecord,
): string {
  const hasRailA = districtA.transit.stations.length > 0;
  const hasRailB = districtB.transit.stations.length > 0;

  if (districtA.id === districtB.id) {
    if (hasRailA) {
      return `${districtA.displayName}（${formatStationNames(districtA)}）の候補物件から最寄り駅まで、坂道・歩道・夜間の明るさや冬の路面を含めて実際の徒歩時間を確認しましょう。`;
    }
    return `${districtA.displayName}は地区内に鉄道駅がないため、候補物件から隣接地区の駅や最寄りバス停までの距離・移動経路を実際に歩いて確認しましょう。`;
  }

  if (hasRailA && hasRailB) {
    return `${districtA.displayName}（${formatStationNames(districtA)}）と${districtB.displayName}（${formatStationNames(districtB)}）それぞれで、候補物件から最寄り駅まで坂道・歩道・夜間の明るさや冬の路面を含めて実際の徒歩時間を確認しましょう。`;
  }

  if (hasRailA || hasRailB) {
    const withRail = hasRailA ? districtA : districtB;
    const withoutRail = hasRailA ? districtB : districtA;
    return `${withRail.displayName}（${formatStationNames(withRail)}）でも物件からの実測時間を確かめ、${withoutRail.displayName}（地区内に駅なし）では隣接地区の駅やバス停への移動手段・徒歩時間を含めて現地で確認しましょう。`;
  }

  return `${districtA.displayName}・${districtB.displayName}ともに地区内に鉄道駅がないため、候補物件から隣接地区の駅や最寄りバス停までの距離・移動経路を実際に歩いて確認しましょう。`;
}

function buildNextSteps(
  districtA: DistrictRecord,
  districtB: DistrictRecord,
): NextCheckItem[] {
  return [
    {
      id: "walk-to-station",
      title: "候補物件から駅まで実際に歩く",
      detail: buildWalkStepDetail(districtA, districtB),
    },
    {
      id: "check-commute-frequency",
      title: "通勤時間帯の便を確認する",
      detail:
        "平日の朝夕の運行本数や最終便の時刻を、最寄り駅・停留所ごとに時刻表で確認しましょう。",
      href: "/last-bus/",
      linkLabel: "停留所ごとの最終バス時刻を確認（/last-bus/） →",
      isExternal: false,
    },
    {
      id: "check-hazard-map",
      title: "物件の住所で市のハザードマップを見る",
      detail:
        "同じ地区内でも番地ごとに浸水想定や土砂災害区域が異なります。候補物件の住所を地図で重ねて確認しましょう。",
      href: "#section-disaster",
      linkLabel: "2地区のハザードマップ・松本デジタルまっぷへ ↓",
      isExternal: false,
    },
  ];
}

function buildTransitStationCell(
  d: DistrictRecord,
  railPeriod: string,
): ComparisonCell {
  const note =
    d.transit.stations
      .map((s) => s.boundaryNote)
      .filter((n): n is string => n !== null)
      .join(" ") || d.transit.railCoverageNote;

  if (d.transit.stations.length === 0) {
    return {
      primary: "地区内に駅なし",
      secondary: "0 駅（隣接地区の駅やバス等を利用）",
      availability: "zero",
      periodLabel: railPeriod,
      note,
    };
  }
  return {
    primary: formatStationNames(d),
    secondary: `${d.transit.stations.length} 駅（${uniqueStationLines(d).join("・")}）`,
    availability: "available",
    periodLabel: railPeriod,
    note,
  };
}

function buildTransitBusCell(
  d: DistrictRecord,
  busPeriod: string,
): ComparisonCell {
  if (d.transit.busStopCount === 0) {
    return {
      primary: "対象停留所なし",
      secondary:
        "0 停留所（GTFS-JP対象路線以外の民間バス・地域交通は別途要確認）",
      availability: "zero",
      periodLabel: busPeriod,
      note: d.transit.busCoverageNote,
    };
  }
  const routeSample =
    d.transit.busRoutes.slice(0, 4).join("、") +
    (d.transit.busRoutes.length > 4
      ? ` ほか${d.transit.busRoutes.length - 4}系統`
      : "");
  return {
    primary: formatTopBusStopNames(d),
    secondary: `${formatIntJa(d.transit.busStopCount)} 停留所 / ${formatIntJa(d.transit.busRouteCount)} 系統（${routeSample}）`,
    availability: "available",
    periodLabel: busPeriod,
    note: d.transit.busCoverageNote,
  };
}

function buildSchoolCell(d: DistrictRecord, facPeriod: string): ComparisonCell {
  const { schools } = d.facilities.items;
  const countText = `小学校 ${d.facilities.counts.elementarySchools} / 中学校 ${d.facilities.counts.juniorHighSchools}`;
  if (schools.length === 0) {
    return {
      primary: "地区内に所在校なし",
      secondary: `${countText}（他地区の通学区域に指定）`,
      availability: "zero",
      periodLabel: facPeriod,
      note: "実際の通学指定校は町会ごとに定められています。",
    };
  }
  return {
    primary: schools.map((s) => s.name).join("・"),
    secondary: countText,
    availability: "available",
    periodLabel: facPeriod,
    note: "実際の通学指定校は町会ごとに定められています。",
  };
}

function buildLibraryCell(
  d: DistrictRecord,
  facPeriod: string,
): ComparisonCell {
  const { libraries } = d.facilities.items;
  if (libraries.length === 0) {
    return {
      primary: "地区内に図書館なし",
      secondary: "0 館（市内他館も利用できます）",
      availability: "zero",
      periodLabel: facPeriod,
      note: null,
    };
  }
  return {
    primary: libraries.map((f) => f.name).join("・"),
    secondary: `${d.facilities.counts.libraries} 館`,
    availability: "available",
    periodLabel: facPeriod,
    note: null,
  };
}

function buildNamedCountCell(
  names: readonly string[],
  countUnitText: string,
  emptyPrimary: string,
  facPeriod: string,
): ComparisonCell {
  if (names.length === 0) {
    return {
      primary: emptyPrimary,
      secondary: countUnitText,
      availability: "zero",
      periodLabel: facPeriod,
      note: null,
    };
  }
  return {
    primary: names.join("・"),
    secondary: countUnitText,
    availability: "available",
    periodLabel: facPeriod,
    note: null,
  };
}

function buildBranchAndParksCell(
  d: DistrictRecord,
  facPeriod: string,
): ComparisonCell {
  const {
    branchOffices,
    parks,
    culturalMuseums,
    sportsFacilities,
    childCenters,
  } = d.facilities.counts;
  const repNames = [
    ...d.facilities.items.branchOffices.map((f) => f.name),
    ...d.facilities.items.parksSample.slice(0, 2),
  ];
  const countsSummary = `支所等 ${branchOffices} / 公園 ${parks} / 文化・スポーツ・児童館 ${culturalMuseums + sportsFacilities + childCenters} 件`;
  const primary =
    repNames.length > 0
      ? `${repNames.join("・")}${parks > 2 ? " ほか" : ""}`
      : `支所等 ${branchOffices} / 公園 ${parks}`;
  return {
    primary,
    secondary: countsSummary,
    availability: "available",
    periodLabel: facPeriod,
    note: null,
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
      limitationNote: null,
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
      limitationNote: null,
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
      limitationNote: null,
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
      limitationNote: null,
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
      limitationNote: null,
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
      limitationNote: null,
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
      limitationNote:
        "旧本庁管内13地区・旧寿3地区は市統計で合算集計のため個別値未公表",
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
      limitationNote:
        "地区内に駅があっても、物件からの徒歩時間・運行本数までは分かりません",
      periodLabel: railPeriod,
      cellA: buildTransitStationCell(districtA, railPeriod),
      cellB: buildTransitStationCell(districtB, railPeriod),
      neutralDiff: formatSignedIntDiff(
        districtA.transit.stations.length,
        districtB.transit.stations.length,
        "駅",
      ),
    },
    {
      id: "bus-stops",
      label: "バス停・乗り入れ系統（GTFS-JP）",
      definitionNote: "ぐるっとまつもとバス34路線のみ収録",
      limitationNote:
        "地区内にバス停があっても、通勤時間帯の便数や物件からの距離までは分かりません",
      periodLabel: busPeriod,
      cellA: buildTransitBusCell(districtA, busPeriod),
      cellB: buildTransitBusCell(districtB, busPeriod),
      neutralDiff: formatSignedIntDiff(
        districtA.transit.busStopCount,
        districtB.transit.busStopCount,
        "停留所",
      ),
    },
  ];

  const facilityRows: ComparisonMetricRow[] = [
    {
      id: "schools",
      label: "市立小学校・中学校（地区内所在）",
      definitionNote: "施設所在地の地域区分（通学区域は町会単位で指定）",
      limitationNote:
        "地区内に学校があっても、実際の通学指定校は町会・住所ごとの確認が必要です",
      periodLabel: facPeriod,
      cellA: buildSchoolCell(districtA, facPeriod),
      cellB: buildSchoolCell(districtB, facPeriod),
      neutralDiff: null,
    },
    {
      id: "libraries",
      label: "市立図書館",
      definitionNote:
        "松本デジタルまっぷ公共施設データ「図書館」区分（全11館）",
      limitationNote: null,
      periodLabel: facPeriod,
      cellA: buildLibraryCell(districtA, facPeriod),
      cellB: buildLibraryCell(districtB, facPeriod),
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
      limitationNote: null,
      periodLabel: facPeriod,
      cellA: buildNamedCountCell(
        districtA.facilities.items.kominkan.map((f) => f.name),
        `${districtA.facilities.counts.kominkan} 館`,
        "未掲載",
        facPeriod,
      ),
      cellB: buildNamedCountCell(
        districtB.facilities.items.kominkan.map((f) => f.name),
        `${districtB.facilities.counts.kominkan} 館`,
        "未掲載",
        facPeriod,
      ),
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
      limitationNote: null,
      periodLabel: facPeriod,
      cellA: buildNamedCountCell(
        districtA.facilities.items.welfarePlazas.map((f) => f.name),
        `${districtA.facilities.counts.welfarePlazas} 箇所`,
        "該当なし",
        facPeriod,
      ),
      cellB: buildNamedCountCell(
        districtB.facilities.items.welfarePlazas.map((f) => f.name),
        `${districtB.facilities.counts.welfarePlazas} 箇所`,
        "該当なし",
        facPeriod,
      ),
      neutralDiff: formatSignedIntDiff(
        districtA.facilities.counts.welfarePlazas,
        districtB.facilities.counts.welfarePlazas,
        "箇所",
      ),
    },
    {
      id: "branch-and-parks",
      label: "庁舎・支所・公園・文化スポーツ",
      definitionNote:
        "市庁舎/支所・文化/博物館・体育施設・児童館・公園緑地の収録",
      limitationNote: null,
      periodLabel: facPeriod,
      cellA: buildBranchAndParksCell(districtA, facPeriod),
      cellB: buildBranchAndParksCell(districtB, facPeriod),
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
    summaryRows: buildSummaryRows(districtA, districtB),
    nextSteps: buildNextSteps(districtA, districtB),
    populationRows,
    transitRows,
    facilityRows,
    areaDensityComparable,
    cautions,
  };
}
