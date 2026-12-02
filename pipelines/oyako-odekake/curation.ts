import type {
  AgeSuitability,
  AmenityEntry,
  OyakoAreaGroup,
  OyakoSchedule,
  ReservationStatus,
} from "../../src/lib/oyako-odekake-schema";

export const OFFICIAL_OYAKO_LINKS = {
  kosodateSpaces:
    "https://www.city.matsumoto.nagano.jp/site/kosodate/list351-1199.html",
  kodomoPlazaGuide:
    "https://www.city.matsumoto.nagano.jp/site/kosodate/108300.html",
  kodomoPlazaLine:
    "https://www.city.matsumoto.nagano.jp/site/kosodate/168870.html",
  jidokanList: "https://www.city.matsumoto.nagano.jp/site/kosodate/2449.html",
  tsudoiList: "https://www.city.matsumoto.nagano.jp/site/kosodate/2588.html",
  babyRestRoom: "https://www.city.matsumoto.nagano.jp/site/kosodate/2570.html",
  cityParks: "https://www.city.matsumoto.nagano.jp/soshiki/84/3292.html",
} as const;

export const OYAKO_AREA_LABELS: Record<OyakoAreaGroup, string> = {
  central: "市街地（中心・城北・城東・庄内・鎌田など）",
  north_east: "北部・東部（浅間・本郷・岡田・山辺など）",
  south: "南部（芳川・寿・笹賀・神林・今井・中山など）",
  west: "西部（島内・島立・新村・和田・梓川・波田）",
};

const CENTRAL_DISTRICTS = new Set([
  "第一",
  "第二",
  "第三",
  "中央",
  "城東",
  "城北",
  "白板",
  "東部",
  "安原",
  "田川",
  "鎌田",
  "庄内",
  "松南",
]);

const NORTH_EAST_DISTRICTS = new Set([
  "本郷",
  "岡田",
  "里山辺",
  "入山辺",
  "四賀",
]);

const SOUTH_DISTRICTS = new Set([
  "芳川",
  "寿",
  "寿台",
  "笹賀",
  "神林",
  "今井",
  "中山",
  "内田",
  "松原",
]);

const WEST_DISTRICTS = new Set([
  "島内",
  "島立",
  "新村",
  "和田",
  "梓川",
  "波田",
  "安曇",
  "奈川",
]);

function lookupSingleAreaGroup(token: string): OyakoAreaGroup | null {
  if (CENTRAL_DISTRICTS.has(token)) return "central";
  if (NORTH_EAST_DISTRICTS.has(token)) return "north_east";
  if (SOUTH_DISTRICTS.has(token)) return "south";
  if (WEST_DISTRICTS.has(token)) return "west";
  return null;
}

/**
 * 松本市の地域区分文字列を 4 つの親エリア区分へ分類する。
 * 「神林・今井」のような複合地域名も構成地域から判定する。
 */
export function inferOyakoAreaGroup(district: string): OyakoAreaGroup {
  const norm = district.trim();
  const direct = lookupSingleAreaGroup(norm);
  if (direct) return direct;

  for (const part of norm.split(/[・、/,\s]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const matched = lookupSingleAreaGroup(trimmed);
    if (matched) return matched;
  }

  return "central";
}

export const EXCLUDED_FACILITY_KEYWORDS = [
  "なんぶすくすく",
  "しいのみ学園",
  "あるぷキッズ",
  "放課後児童クラブ",
  "児童発達支援",
] as const;

export interface KodomoPlazaCuration {
  id: string;
  facilityNumber: string | null;
  districtFallback: string;
  normalScheduleText: string;
  closedDaysText: string;
  schedule: OyakoSchedule;
  recommendedRank: number;
}

export const KODOMO_PLAZA_CURATIONS: Record<string, KodomoPlazaCuration> = {
  筑摩こどもプラザ: {
    id: "chikuma-kodomo-plaza",
    facilityNumber: "677",
    districtFallback: "庄内",
    normalScheduleText: "月〜金 8:30〜17:00（16:30〜夕方のお楽しみタイム）",
    closedDaysText: "土曜・日曜・祝日・年末年始（12/29〜1/3）",
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5],
      defaultWindow: { openMinutes: 8 * 60 + 30, closeMinutes: 17 * 60 },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    recommendedRank: 1,
  },
  小宮こどもプラザ: {
    id: "komiya-kodomo-plaza",
    facilityNumber: "1561",
    districtFallback: "島内",
    normalScheduleText: "月〜金 8:30〜17:00（16:30〜夕方のお楽しみタイム）",
    closedDaysText: "土曜・日曜・祝日・年末年始（12/29〜1/3）",
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5],
      defaultWindow: { openMinutes: 8 * 60 + 30, closeMinutes: 17 * 60 },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    recommendedRank: 2,
  },
  南郷こどもプラザ: {
    id: "nango-kodomo-plaza",
    facilityNumber: "1562",
    districtFallback: "本郷",
    normalScheduleText: "月〜金 8:30〜17:00（16:30〜夕方のお楽しみタイム）",
    closedDaysText: "土曜・日曜・祝日・年末年始（12/29〜1/3）",
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5],
      defaultWindow: { openMinutes: 8 * 60 + 30, closeMinutes: 17 * 60 },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    recommendedRank: 2,
  },
  波田こどもプラザ: {
    id: "hata-kodomo-plaza",
    facilityNumber: "678",
    districtFallback: "波田",
    normalScheduleText: "月〜金 8:30〜17:00（16:30〜夕方のお楽しみタイム）",
    closedDaysText: "土曜・日曜・祝日・年末年始（12/29〜1/3）",
    schedule: {
      kind: "structured",
      openDays: [1, 2, 3, 4, 5],
      defaultWindow: { openMinutes: 8 * 60 + 30, closeMinutes: 17 * 60 },
      tsudoiWindow: null,
      closedOnHolidays: true,
      mondayHolidayRule: "none",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    recommendedRank: 3,
  },
  "芳川こどもプラザ（あんさんぶる）": {
    id: "yoshikawa-kodomo-plaza",
    facilityNumber: null,
    districtFallback: "芳川",
    normalScheduleText:
      "火〜日 9:00〜17:00（土日・祝も通常開館／16:30〜お楽しみタイム）",
    closedDaysText: "月曜休館（月曜が祝日の場合は開館し翌平日休館）、年末年始",
    schedule: {
      kind: "structured",
      openDays: [0, 2, 3, 4, 5, 6],
      defaultWindow: { openMinutes: 9 * 60, closeMinutes: 17 * 60 },
      tsudoiWindow: null,
      closedOnHolidays: false,
      mondayHolidayRule: "open_and_close_next_weekday",
      yearEndClosed: { startMmdd: "12-29", endMmdd: "01-03" },
    },
    recommendedRank: 1,
  },
};

export const JIDOKAN_SLUG_BY_NAME: Record<string, string> = {
  あがた児童センター: "agata-jidokan-center",
  山辺児童センター: "yamabe-jidokan-center",
  浅間児童センター: "asama-jidokan-center",
  高宮児童センター: "takamiya-jidokan-center",
  鎌田児童センター: "kamada-jidokan-center",
  芳川児童センター: "yoshikawa-jidokan-center",
  島立児童センター: "shimadachi-jidokan-center",
  島内児童センター: "shimauchi-jidokan-center",
  田川児童センター: "tagawa-jidokan-center",
  筑摩児童センター: "tsukama-jidokan-center",
  並柳児童センター: "namiyanagi-jidokan-center",
  寿児童センター: "kotobuki-jidokan-center",
  菅野児童センター: "sugano-jidokan-center",
  二子児童センター: "futago-jidokan-center",
  今井児童センター: "imai-jidokan-center",
  梓川児童センター: "azusagawa-jidokan-center",
  波田児童センター: "hata-jidokan-center",
  明善児童センター: "meizen-jidokan-center",
  中山児童センター: "nakayama-jidokan-center",
  元町児童館: "motomachi-jidokan",
  南郷児童館: "nango-jidokan",
  岡田児童センター: "okada-jidokan-center",
  和田児童センター: "wada-jidokan-center",
  新村児童センター: "niimura-jidokan-center",
  南部児童センター: "nanbu-jidokan-center",
  沢村児童センター: "sawamura-jidokan-center",
};

export interface ParkCuration {
  id: string;
  facilityNumber: string;
  name: string;
  addressOverride?: string;
  districtOverride?: string;
  feeText: string;
  ageSuitability: AgeSuitability;
  targetAgeSummary: string;
  reservationStatus: ReservationStatus;
  reservationDetail: string;
  usageConditions: string[];
  amenities: {
    diaperChanging: AmenityEntry;
    nursingRoom: AmenityEntry;
    parking: AmenityEntry;
  };
  normalScheduleText: string;
  closedDaysText: string;
  temporaryClosureNotice: string;
  schedule: OyakoSchedule;
  officialUrl: string;
  sourceUpdatedAt: string | null;
  recommendedRank: number;
}

export const PARK_CURATIONS: readonly ParkCuration[] = [
  {
    id: "alps-park",
    facilityNumber: "963",
    name: "松本市アルプス公園",
    addressOverride: "松本市蟻ヶ崎2455-11",
    feeText:
      "入園無料（山と自然博物館・小鳥と小動物の森も無料／ドリームコースター有料）",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（子供冒険広場・小鳥と小動物の森・博物館／コースターは未就学児2人乗りに保護者同乗可）",
    reservationStatus: "not_required",
    reservationDetail:
      "一般入園は予約不要（団体利用・行為許可等は事前申請要。ドリームコースターは現地券売・雨天中止）",
    usageConditions: [
      "公園敷地内は全面禁煙・ゴミは持ち帰り（テント・サンシェイド・キャンプ禁止）",
      "小鳥と小動物の森はペット同伴入園不可（ふれあい広場は工事休止案内あり）",
      "山と自然博物館の授乳室は無料エリアにありますが、利用時は職員へ声掛け要",
    ],
    amenities: {
      diaperChanging: {
        status: "available",
        detail:
          "園内「山と自然博物館」授乳室にベビーベッドあり（9:00〜17:00・毎週火曜および12/29〜1/3休館、利用時声掛け要）",
      },
      nursingRoom: {
        status: "available",
        detail:
          "園内「山と自然博物館」に授乳室・調乳用のお湯提供あり（9:00〜17:00・毎週火曜および12/29〜1/3休館、無料エリア）",
      },
      parking: {
        status: "available",
        detail:
          "普通車・大型バス駐車場あり（南入口・東入口・北入口。北入口駐車場トイレ等は12/11〜冬季閉鎖）",
      },
    },
    normalScheduleText:
      "公園内は終日開放（山と自然博物館 9:00〜17:00／小鳥と小動物の森 9:00〜16:30、11〜3月は16:00まで）",
    closedDaysText:
      "公園は年中無休（山と自然博物館は毎週火曜・12/29〜1/3休館、祝日の場合は翌平日休館）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。12/11〜一部トイレ冬季閉鎖（北入口駐車場・花の丘・香りの森）、気温により16時頃〜夜間閉鎖の場合、また展望台建て替え工事や年次点検停電等の臨時制限があるため、訪問前に公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote:
        "博物館 9:00〜17:00（火曜・年末年始休）／小鳥と小動物の森 9:00〜16:30（冬〜16:00）／12/11〜一部トイレ冬季閉鎖",
    },
    officialUrl: "https://toybox-net.jp/alpspark/",
    sourceUpdatedAt: "2026-11-14",
    recommendedRank: 1,
  },
  {
    id: "agata-no-mori-park",
    facilityNumber: "961",
    name: "あがたの森公園",
    addressOverride: "松本市県3丁目2102番15",
    feeText: "入園無料",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（芝生広場「平和ひろば」・散策路／隣接のあがたの森文化会館に赤ちゃん休憩室あり）",
    reservationStatus: "not_required",
    reservationDetail:
      "公園の散策・広場利用は予約不要（文化会館の貸室や広場を専用・イベント利用する場合のみ要申請）",
    usageConditions: [
      "公園自体は常時開放。授乳・おむつ替えは隣接「あがたの森文化会館」（県3-1-1）の開館時間内に利用可",
      "使用済みおむつ等のゴミは持ち帰り",
    ],
    amenities: {
      diaperChanging: {
        status: "available",
        detail:
          "公園内「あがたの森文化会館」バリアフリートイレ（2か所）におむつ替えベッドあり（文化会館開館時間のみ：9:00〜22:00、日曜〜17:00／月・祝・12/29〜1/3休館）",
      },
      nursingRoom: {
        status: "available",
        detail:
          "公園内「あがたの森文化会館」で職員案内による授乳場所・調乳用のお湯提供あり（文化会館開館時間のみ／月・祝・12/29〜1/3休館）",
      },
      parking: {
        status: "available",
        detail:
          "無料駐車場あり（公園・文化会館共用 約130台。イベント開催時や週末は混雑・満車注意）",
      },
    },
    normalScheduleText:
      "公園内は終日開放（あがたの森文化会館は 9:00〜22:00・日曜〜17:00／あがたの森図書館は火〜金 10:00〜19:00・土日 〜17:00）",
    closedDaysText:
      "公園は年中無休（併設の文化会館・図書館は月曜・祝日・年末年始休館など各施設基準による）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。園内ヒマラヤスギ等の伐採・剪定作業やイベント（クラフトフェア等）による利用制限・駐車場混雑が発生する場合があるため、事前に松本市公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote:
        "文化会館（赤ちゃん休憩室）は月曜・日曜以外の祝日・12/29〜1/3休館",
    },
    officialUrl: "https://www.city.matsumoto.nagano.jp/soshiki/84/3292.html",
    sourceUpdatedAt: "2026-11-13",
    recommendedRank: 2,
  },
  {
    id: "shinshu-skypark",
    facilityNumber: "1031",
    name: "松本平広域公園（信州スカイパーク）",
    addressOverride: "松本市神林5300（今井・神林・笹賀・空港東エリア）",
    districtOverride: "神林・今井",
    feeText: "入園無料（競技場・コート等の有料施設を除く）",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（大芝生広場・アスレチック広場・おもしろ自転車広場・ファミリースポーツゾーン南管理棟に授乳室あり）",
    reservationStatus: "not_required",
    reservationDetail:
      "公園・芝生広場・遊具・授乳室は予約不要（競技場・球技場・会議室等の有料施設利用は窓口・システム予約要）",
    usageConditions: [
      "公園内はゴミ箱なし（ゴミは各自持ち帰り）。夜間・長時間の駐車は不可",
      "信州まつもと空港に隣接するため、凧揚げ・ラジコン・小型無人機（ドローン等）・花火は禁止",
    ],
    amenities: {
      diaperChanging: {
        status: "available",
        detail:
          "ファミリースポーツゾーン・南管理棟内（最寄り：第4号駐車場）の授乳室にオムツ替え用ベビーベッドあり",
      },
      nursingRoom: {
        status: "available",
        detail:
          "ファミリースポーツゾーン・南管理棟内に授乳室あり（授乳用ソファ・ベビーチェア・ミルク用お湯あり、キッズコーナー併設）",
      },
      parking: {
        status: "available",
        detail:
          "園内各ゾーンに無料駐車場あり（普通車2,305台・大型バス57台。夜間・長時間駐車は不可）",
      },
    },
    normalScheduleText:
      "公園内は終日開放（南管理棟・サイクルセンター・有料施設は施設ごとの開館時間あり）",
    closedDaysText:
      "公園は年中無休（管理施設・有料スポーツ施設は別途規定あり）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。イベント・大会開催時の駐車場規制や、積雪・冬季の施設利用制限・管理棟開館時間変更等があるため、お出かけ前に信州スカイパーク公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote:
        "南管理棟の授乳室・キッズコーナーは第4号駐車場最寄り（夜間駐車不可）",
    },
    officialUrl: "https://shinshu-skypark.net/",
    sourceUpdatedAt: null,
    recommendedRank: 2,
  },
  {
    id: "azusagawa-furusato-park",
    facilityNumber: "965",
    name: "梓川ふるさと公園",
    addressOverride: "松本市梓川梓7077-1",
    feeText: "入園無料（バーベキュー施設・マレットゴルフ無料／運動場等は有料）",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（水辺の広場のコンビネーション遊具・水遊び・散策路・フットサルハーフコート等）",
    reservationStatus: "not_required",
    reservationDetail:
      "公園・水辺の広場・BBQ・マレットゴルフは予約不要・無料（自由の広場・多目的グラウンド・屋内多目的運動場は窓口等での事前予約・有料）",
    usageConditions: [
      "駐車場の利用時間は 9:00〜17:00（公式案内記載）",
      "バーベキュー施設（4/1〜11/30・9:30〜21:00）とマレットゴルフ場（4月中旬〜11月下旬）は冬季閉鎖",
    ],
    amenities: {
      diaperChanging: { status: "unknown", detail: null },
      nursingRoom: { status: "unknown", detail: null },
      parking: {
        status: "available",
        detail: "普通車150台あり（公式案内記載・駐車場利用時間は 9:00〜17:00）",
      },
    },
    normalScheduleText:
      "公園エリアは終日開放（駐車場利用は 9:00〜17:00／BBQ施設は 4/1〜11/30 9:30〜21:00）",
    closedDaysText:
      "公園は年中無休（BBQ・マレットゴルフ等は12月〜3月頃の冬季利用制限あり）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。駐車場の開閉時間（9:00〜17:00）や冬季の設備閉鎖（BBQは12月〜3月休止・水遊び場の稼働時期等）、大会開催による混雑があるため、事前に公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote: "駐車場 9:00〜17:00／BBQ・マレットゴルフ冬季休止",
    },
    officialUrl: "https://www.city.matsumoto.nagano.jp/soshiki/84/4238.html",
    sourceUpdatedAt: "2024-04-01",
    recommendedRank: 4,
  },
  {
    id: "joyama-park",
    facilityNumber: "1033",
    name: "城山公園",
    addressOverride: "松本市蟻ヶ崎1219",
    feeText: "入園無料",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（展望台・芝生・散策路あり。授乳室・おむつ替え設備の有無は未確認）",
    reservationStatus: "not_required",
    reservationDetail:
      "一般入園・散策は予約不要（団体・イベント等の占用は公園緑地課への行為許可申請要）",
    usageConditions: [
      "おむつ替え設備・授乳室の設置情報は公式ページに明記がないため「未確認」としています",
      "高台の公園のため、小さなお子様と展望台・斜面周辺を歩く際はご注意ください",
    ],
    amenities: {
      diaperChanging: { status: "unknown", detail: null },
      nursingRoom: { status: "unknown", detail: null },
      parking: {
        status: "available",
        detail:
          "普通車駐車場あり（松本市公式観光サイト記載・収容台数は未掲載）",
      },
    },
    normalScheduleText: "終日開放（入園自由）",
    closedDaysText: "なし（年中開放）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。積雪・凍結や桜まつり期間等の交通規制・工事により利用や駐車が制限される場合があるため、事前に公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote: null,
    },
    officialUrl: "https://www.city.matsumoto.nagano.jp/soshiki/84/3292.html",
    sourceUpdatedAt: "2021-12-20",
    recommendedRank: 5,
  },
  {
    id: "yoshikawa-park",
    facilityNumber: "1103",
    name: "芳川公園",
    addressOverride: "松本市芳川小屋955番（小屋北1丁目）",
    feeText: "入園無料（芳川公園グラウンドの専用利用は有料）",
    ageSuitability: {
      infant: "available",
      preschool: "available",
      elementary: "available",
    },
    targetAgeSummary:
      "乳幼児〜小学生まで利用可（わんぱく広場の大型コンビネーション遊具・芝生広場・夏場の噴水・カナール／おむつ替え・授乳・駐車場は公式ページ未確認）",
    reservationStatus: "not_required",
    reservationDetail:
      "公園・遊具広場・芝生広場の利用は予約不要（併設の芳川公園グラウンドを専用利用する場合のみ要予約・有料）",
    usageConditions: [
      "おむつ替え設備・授乳室・駐車場の公式記載がないため「未確認」としています",
      "夏場の噴水・カナールでの水遊びは季節稼働のため、稼働時期は現地・公式案内をご確認ください",
    ],
    amenities: {
      diaperChanging: { status: "unknown", detail: null },
      nursingRoom: { status: "unknown", detail: null },
      parking: { status: "unknown", detail: null },
    },
    normalScheduleText:
      "公園エリアは終日開放（併設の芳川公園グラウンドは通年 5:00〜日没まで）",
    closedDaysText: "なし（公園は年中開放）",
    temporaryClosureNotice:
      "※通常開放の参考情報です。冬季の噴水停止や少年野球等の大会による混雑・工事等が発生する場合があるため、事前に公式案内をご確認ください。",
    schedule: {
      kind: "outdoor_open",
      subFacilityHoursNote: "夏場の噴水・カナールは季節稼働",
    },
    officialUrl: "https://www.city.matsumoto.nagano.jp/soshiki/84/3292.html",
    sourceUpdatedAt: "2021-12-20",
    recommendedRank: 6,
  },
];
