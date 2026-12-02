import type {
  OyakoScheduleEvaluation,
  OyakoScheduleStatus,
} from "./oyako-odekake-schedule";
import type {
  AgeSuitability,
  AmenityStatus,
  FacilityCategory,
  OyakoAreaGroup,
  OyakoFacility,
  OyakoSchedule,
  ReservationStatus,
  VenueType,
} from "./oyako-odekake-schema";

export type OyakoPresetId =
  | "all"
  | "rainy_infant"
  | "sunny_outdoor"
  | "elementary"
  | "no_prep";

export type OyakoAgeBand = "all" | "infant" | "preschool" | "elementary";
export type OyakoSortKey = "recommended" | "available_first" | "distance";

export interface OyakoFilterableFacility {
  id: string;
  name: string;
  venueType: VenueType;
  category: FacilityCategory;
  areaGroup: OyakoAreaGroup;
  district: string;
  ageSuitability: AgeSuitability;
  reservationStatus: ReservationStatus;
  hasTsudoiNoHiroba: boolean;
  amenities: {
    diaperChanging: AmenityStatus;
    nursingRoom: AmenityStatus;
    parking: AmenityStatus;
  };
  lat: number;
  lng: number;
  recommendedRank: number;
  schedule: OyakoSchedule;
  searchText: string;
}

export interface OyakoFilterCriteria {
  venueType: "all" | VenueType;
  areaGroup: "all" | OyakoAreaGroup;
  ageBand: OyakoAgeBand;
  requireDiaperChanging: boolean;
  requireNursingRoom: boolean;
  requireParking: boolean;
  noPrepOnly: boolean;
  keyword: string;
}

export const OYAKO_STATUS_SORT_WEIGHT: Record<OyakoScheduleStatus, number> = {
  open_tsudoi: 0,
  open_normal: 1,
  outdoor_open: 2,
  outside_hours: 3,
  closed_normal: 4,
  unknown: 5,
};

/**
 * 初期状態の絞り込み条件を返す。
 */
export function createDefaultOyakoFilterCriteria(): OyakoFilterCriteria {
  return {
    venueType: "all",
    areaGroup: "all",
    ageBand: "all",
    requireDiaperChanging: false,
    requireNursingRoom: false,
    requireParking: false,
    noPrepOnly: false,
    keyword: "",
  };
}

/**
 * ワンタッププリセットに応じた絞り込み条件を組み立てる。
 */
export function applyOyakoPreset(
  preset: OyakoPresetId,
  preserve: Partial<
    Pick<
      OyakoFilterCriteria,
      | "areaGroup"
      | "requireDiaperChanging"
      | "requireNursingRoom"
      | "requireParking"
      | "keyword"
    >
  > = {},
): OyakoFilterCriteria {
  const base = createDefaultOyakoFilterCriteria();
  if (preset === "all") {
    return base;
  }

  const next: OyakoFilterCriteria = {
    ...base,
    ...preserve,
  };

  if (preset === "rainy_infant") {
    next.venueType = "indoor";
    next.ageBand = "infant";
  } else if (preset === "sunny_outdoor") {
    next.venueType = "outdoor";
  } else if (preset === "elementary") {
    next.ageBand = "elementary";
  } else if (preset === "no_prep") {
    next.noPrepOnly = true;
  }

  return next;
}

/**
 * 現在の絞り込み条件がワンタッププリセットのいずれかと完全一致するかを判定する。
 */
export function detectActiveOyakoPreset(
  criteria: OyakoFilterCriteria,
): OyakoPresetId | null {
  const hasSecondaryFilters =
    criteria.areaGroup !== "all" ||
    criteria.requireDiaperChanging ||
    criteria.requireNursingRoom ||
    criteria.requireParking ||
    criteria.keyword.trim() !== "";

  if (
    !hasSecondaryFilters &&
    criteria.venueType === "all" &&
    criteria.ageBand === "all" &&
    !criteria.noPrepOnly
  ) {
    return "all";
  }
  if (
    criteria.venueType === "indoor" &&
    criteria.ageBand === "infant" &&
    !criteria.noPrepOnly
  ) {
    return "rainy_infant";
  }
  if (
    criteria.venueType === "outdoor" &&
    criteria.ageBand === "all" &&
    !criteria.noPrepOnly
  ) {
    return "sunny_outdoor";
  }
  if (
    criteria.venueType === "all" &&
    criteria.ageBand === "elementary" &&
    !criteria.noPrepOnly
  ) {
    return "elementary";
  }
  if (
    criteria.venueType === "all" &&
    criteria.ageBand === "all" &&
    criteria.noPrepOnly
  ) {
    return "no_prep";
  }
  return null;
}

/**
 * 厳格な絞り込み原則に基づき、施設が全条件を満たすかを判定する。
 * 年齢・設備・予約不要の各フィルタでは、確認済みの適合（available / not_required）のみ一致させ、
 * 未確認（unknown）や条件付き（conditional）を「利用可」扱いしない。
 */
export function matchesOyakoFacilityFilter(
  facility: OyakoFilterableFacility,
  criteria: OyakoFilterCriteria,
): boolean {
  if (
    criteria.venueType !== "all" &&
    facility.venueType !== criteria.venueType
  ) {
    return false;
  }

  if (
    criteria.areaGroup !== "all" &&
    facility.areaGroup !== criteria.areaGroup
  ) {
    return false;
  }

  if (
    criteria.ageBand !== "all" &&
    facility.ageSuitability[criteria.ageBand] !== "available"
  ) {
    return false;
  }

  if (
    criteria.requireDiaperChanging &&
    facility.amenities.diaperChanging !== "available"
  ) {
    return false;
  }

  if (
    criteria.requireNursingRoom &&
    facility.amenities.nursingRoom !== "available"
  ) {
    return false;
  }

  if (criteria.requireParking && facility.amenities.parking !== "available") {
    return false;
  }

  if (criteria.noPrepOnly && facility.reservationStatus !== "not_required") {
    return false;
  }

  const keyword = criteria.keyword.trim().toLowerCase();
  if (keyword !== "" && !facility.searchText.includes(keyword)) {
    return false;
  }

  return true;
}

/**
 * 指定された並び替えキーで2つの施設を比較する。
 */
export function compareOyakoFacilities(
  facilityA: OyakoFilterableFacility,
  facilityB: OyakoFilterableFacility,
  sortBy: OyakoSortKey,
  context: {
    evaluations: ReadonlyMap<string, OyakoScheduleEvaluation>;
    distanceMap: ReadonlyMap<string, number>;
    hasUserLocation: boolean;
  },
): number {
  if (sortBy === "available_first") {
    const evA = context.evaluations.get(facilityA.id);
    const evB = context.evaluations.get(facilityB.id);
    const wA = evA ? OYAKO_STATUS_SORT_WEIGHT[evA.status] : 9;
    const wB = evB ? OYAKO_STATUS_SORT_WEIGHT[evB.status] : 9;
    if (wA !== wB) return wA - wB;
  } else if (sortBy === "distance" && context.hasUserLocation) {
    const dA = context.distanceMap.get(facilityA.id) ?? Number.MAX_SAFE_INTEGER;
    const dB = context.distanceMap.get(facilityB.id) ?? Number.MAX_SAFE_INTEGER;
    if (dA !== dB) return dA - dB;
  }

  if (facilityA.recommendedRank !== facilityB.recommendedRank) {
    return facilityA.recommendedRank - facilityB.recommendedRank;
  }
  return facilityA.name.localeCompare(facilityB.name, "ja");
}

/**
 * キーワード検索用の正規化テキストを組み立てる。
 */
export function buildOyakoSearchText(
  facility: OyakoFacility,
  areaLabel: string,
): string {
  return [
    facility.name,
    facility.categoryLabel,
    facility.venueType === "indoor" ? "屋内 雨の日" : "屋外 外あそび 公園",
    facility.district,
    areaLabel,
    facility.address,
    facility.targetAgeSummary,
    facility.reservationDetail,
    facility.hasTsudoiNoHiroba ? "つどいの広場" : "",
    facility.amenities.diaperChanging.detail ?? "",
    facility.amenities.nursingRoom.detail ?? "",
    facility.amenities.parking.detail ?? "",
    ...facility.usageConditions,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/**
 * 現在地からの距離バッジ文字列（1km未満は m、以上は km 小数1桁）を整形する。
 */
export function formatOyakoDistanceBadge(km: number): string {
  return km < 1
    ? `現在地から 約${Math.round(km * 1000)}m`
    : `現在地から 約${km.toFixed(1)}km`;
}
