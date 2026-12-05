import type { DistrictRecord } from "./area-compare-schema";

/**
 * 松本市公式サイト「お住まいの地区名を知りたい場合」（町会名・地区名一覧）
 */
export const CHOKAI_DISTRICT_GUIDE_URL =
  "https://www.city.matsumoto.nagano.jp/site/chiku-info/57661.html";

/**
 * 全35地区の「場所の目印」（駅・主要施設・町名など `src/data/area-compare.json` 収録情報に基づく）。
 */
export const DISTRICT_LANDMARKS: Readonly<Record<string, string>> = {
  daiichi: "松本駅お城口・中町周辺",
  daini: "市民芸術館・相澤病院・栄町周辺",
  daisan: "あがたの森公園・美術館・県町周辺",
  tobu: "清水・桜町・東町周辺",
  chuo: "松本城・市役所・大名町周辺",
  johoku: "中央図書館・開智・蟻ケ崎周辺",
  yasuhara: "旭町・桐・信大病院南側周辺",
  joto: "信州大学・元町・女鳥羽周辺",
  shiraita: "北松本駅・アルプス公園・宮渕周辺",
  tagawa: "松本駅アルプス口・渚駅・巾上周辺",
  shonai: "出川・筑摩・並柳周辺",
  kamada: "西松本駅・鎌田・征矢野・石芝周辺",
  shonan: "南松本駅・双葉・宮田周辺",
  shimauchi: "島内駅・島高松駅・ラーラ松本周辺",
  nakayama: "中山・埴原・棚峯周辺",
  shimadachi: "信濃荒井駅・大庭駅・合同庁舎周辺",
  niimura: "新村駅・松本大学前・下新駅周辺",
  wada: "和田・臨空工業団地周辺",
  kanbayashi: "神林・下神・神林高速バス停周辺",
  sasaga: "二子・神戸・松本空港東側周辺",
  yoshikawa: "平田駅・村井駅・野溝周辺",
  kotobuki: "寿・赤木・白川・瀬黒周辺",
  kotobukidai: "寿台・寿台図書館周辺",
  okada: "岡田町・松岡・田溝池周辺",
  iriyamabe: "入山辺・桐原・三城方面",
  satoyamabe: "里山辺・湯の原・薄町・松本民芸館周辺",
  imai: "信州スカイパーク・空港図書館・今井周辺",
  uchida: "内田・牛伏寺・崖の湯方面",
  hongo: "浅間温泉・惣社・本郷図書館周辺",
  matsubara: "松原・寿台東口周辺",
  shiga: "四賀支所・会田・刈谷原・化石館方面",
  azumi: "上高地・沢渡・稲核・島々方面",
  nagawa: "奈川・奈川高原・寄合渡方面",
  azusagawa: "梓川支所・梓川図書館・立田周辺",
  hata: "波田駅・新島々駅・上高地線沿線",
};

/**
 * 地区IDに対応する場所の目印を返す。未定義の場合は空文字を返す。
 */
export function getDistrictLandmark(districtId: string): string {
  return DISTRICT_LANDMARKS[districtId] ?? "";
}

/**
 * 地区名に場所の目印を添えた表示ラベルを返す（例: `第一地区（松本駅お城口・中町周辺）`）。
 */
export function formatDistrictWithLandmark(
  district: Pick<DistrictRecord, "id" | "displayName">,
): string {
  const landmark = getDistrictLandmark(district.id);
  return landmark
    ? `${district.displayName}（${landmark}）`
    : district.displayName;
}
