import type {
  FacilityCategory,
  NonGtfsTransit,
} from "../../src/lib/daytime-bus-schema";
import type { GtfsFeedId } from "../../src/lib/last-bus-schema";

export interface PilotRouteSpec {
  readonly key: string;
  readonly feedId: GtfsFeedId;
  readonly routeId: string;
  readonly expectedName: string;
  readonly timetablePdfUrl: string;
}

export const PILOT_ROUTE_SPECS: readonly PilotRouteSpec[] = [
  {
    key: "guruttomatsumotobus1:15",
    feedId: "guruttomatsumotobus1",
    routeId: "15",
    expectedName: "北市内線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123452.pdf",
  },
  {
    key: "guruttomatsumotobus1:21",
    feedId: "guruttomatsumotobus1",
    routeId: "21",
    expectedName: "山形線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123467.pdf",
  },
  {
    key: "guruttomatsumotobus1:22",
    feedId: "guruttomatsumotobus1",
    routeId: "22",
    expectedName: "寿台線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123468.pdf",
  },
  {
    key: "guruttomatsumotobus1:25",
    feedId: "guruttomatsumotobus1",
    routeId: "25",
    expectedName: "並柳団地線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123471.pdf",
  },
  {
    key: "guruttomatsumotobus2:11",
    feedId: "guruttomatsumotobus2",
    routeId: "11",
    expectedName: "タウンスニーカー東コース",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123455.pdf",
  },
  {
    key: "guruttomatsumotobus2:12",
    feedId: "guruttomatsumotobus2",
    routeId: "12",
    expectedName: "タウンスニーカー南コース",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123456.pdf",
  },
  {
    key: "guruttomatsumotobus2:13",
    feedId: "guruttomatsumotobus2",
    routeId: "13",
    expectedName: "南部循環線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123457.pdf",
  },
  {
    key: "guruttomatsumotobus2:17",
    feedId: "guruttomatsumotobus2",
    routeId: "17",
    expectedName: "南松本・山形線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123478.pdf",
  },
  {
    key: "guruttomatsumotobus2:18",
    feedId: "guruttomatsumotobus2",
    routeId: "18",
    expectedName: "梓川・波田線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123479.pdf",
  },
  {
    key: "guruttomatsumotobus2:19",
    feedId: "guruttomatsumotobus2",
    routeId: "19",
    expectedName: "村井・山形線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123480.pdf",
  },
  {
    key: "guruttomatsumotobus2:20",
    feedId: "guruttomatsumotobus2",
    routeId: "20",
    expectedName: "朝日・波田線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123481.pdf",
  },
  {
    key: "guruttomatsumotobus2:28",
    feedId: "guruttomatsumotobus2",
    routeId: "28",
    expectedName: "中山線",
    timetablePdfUrl:
      "https://www.city.matsumoto.nagano.jp/uploaded/attachment/123487.pdf",
  },
];

export const POPULAR_ORIGIN_STOP_NAMES = [
  "松本駅お城口",
  "松本バスターミナル",
  "バスターミナル北",
  "松本駅アルプス口",
  "南松本駅",
  "村井駅",
  "波田駅",
] as const;

export interface CuratedFacilitySpec {
  readonly id: string;
  readonly name: string;
  readonly category: FacilityCategory;
  readonly areaLabel: string;
  readonly fallbackAddress: string;
  readonly officialUrl: string;
  readonly officialUrlLabel: string;
  readonly mhlwId: string | null;
  readonly mhlwKind: "hospital" | "clinic" | null;
  readonly nearestStopNames: readonly string[];
  readonly walkingAccessBasis: string;
  readonly hoursNotice: string;
}

export const CURATED_FACILITY_SPECS: readonly CuratedFacilitySpec[] = [
  {
    id: "shinshu-univ-hospital",
    name: "信州大学医学部附属病院",
    category: "medical",
    areaLabel: "旭（信大周辺）",
    fallbackAddress: "長野県松本市旭3丁目1-1",
    officialUrl: "https://wwwhp.md.shinshu-u.ac.jp/access/index.html",
    officialUrlLabel:
      "信州大学医学部附属病院 交通アクセス（診療・受付案内もこちら）",
    mhlwId: "2011205900410",
    mhlwKind: "hospital",
    nearestStopNames: ["信大病院玄関前", "信大病院南口"],
    walkingAccessBasis:
      "病院公式の交通アクセス案内および松本市公式時刻表（北市内線）に基づき、西まわりの最寄り「信大病院玄関前」と東まわりの最寄り「信大病院南口」を案内しています（直線距離による徒歩距離算出は行っていません）。",
    hoursNotice:
      "診療時間・外来受付時間・休診日は本サイトへ転載していません。受診前に公式ホームページをご確認ください。",
  },
  {
    id: "aizawa-hospital",
    name: "相澤病院",
    category: "medical",
    areaLabel: "本庄（松本駅東側）",
    fallbackAddress: "長野県松本市本庄2丁目5-1",
    officialUrl: "https://aizawahospital.jp/access/",
    officialUrlLabel: "相澤病院 交通アクセス（外来・診療案内もこちら）",
    mhlwId: "2011205901130",
    mhlwKind: "hospital",
    nearestStopNames: ["相澤病院"],
    walkingAccessBasis:
      "病院公式の交通アクセス案内および松本市公式路線図（タウンスニーカー南コース・南部循環線・並柳団地線）に基づき、病院敷地前の「相澤病院」停留所を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "診療時間・受付時間・休診日は本サイトへ転載していません。受診前に公式ホームページをご確認ください。",
  },
  {
    id: "matsumoto-medical-center",
    name: "まつもと医療センター",
    category: "medical",
    areaLabel: "村井町南",
    fallbackAddress: "長野県松本市村井町南2-20-30",
    officialUrl: "https://matsumoto.hosp.go.jp/access/index.html",
    officialUrlLabel:
      "まつもと医療センター 交通アクセス（外来・休診案内もこちら）",
    mhlwId: "2011205900380",
    mhlwKind: "hospital",
    nearestStopNames: ["まつもと医療センター前", "まつもと医療センター"],
    walkingAccessBasis:
      "病院公式の交通アクセス案内および松本市公式路線図に基づき、寿台線の「まつもと医療センター前」および地域連携バス（村井・山形線）の「まつもと医療センター」「まつもと医療センター前」を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "診療時間・受付時間・休診日は本サイトへ転載していません。受診前に公式ホームページをご確認ください。",
  },
  {
    id: "matsumoto-city-hospital",
    name: "松本市立病院",
    category: "medical",
    areaLabel: "波田",
    fallbackAddress: "長野県松本市波田4417-180",
    officialUrl: "https://www.mt-hsp.jp/about/access.php",
    officialUrlLabel: "松本市立病院 交通アクセス（外来・診療案内もこちら）",
    mhlwId: "2011205902430",
    mhlwKind: "hospital",
    nearestStopNames: ["松本市立病院"],
    walkingAccessBasis:
      "病院公式の交通アクセス案内および松本市公式路線図（朝日・波田線）に基づき、病院最寄りの「松本市立病院」停留所を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "診療時間・受付時間・休診日は本サイトへ転載していません。受診前に公式ホームページをご確認ください。",
  },
  {
    id: "azusagawa-clinic",
    name: "梓川診療所",
    category: "medical",
    areaLabel: "梓川",
    fallbackAddress: "長野県松本市梓川梓2344-1",
    officialUrl: "https://azusa-clinic.jp/",
    officialUrlLabel: "梓川診療所 公式サイト（診療時間・休診日はこちら）",
    mhlwId: "2022206004820",
    mhlwKind: "clinic",
    nearestStopNames: ["梓川診療所"],
    walkingAccessBasis:
      "診療所公式案内および松本市公式路線図（梓川・波田線）に基づき、最寄り停留所「梓川診療所」を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "診療時間・受付時間・休診日は本サイトへ転載していません。受診前に公式サイトをご確認ください。",
  },
  {
    id: "aeon-mall-matsumoto",
    name: "イオンモール松本",
    category: "shopping",
    areaLabel: "中央（あがたの森方面）",
    fallbackAddress: "長野県松本市中央4-9-51",
    officialUrl: "https://matsumoto.aeonmall.jp/access",
    officialUrlLabel:
      "イオンモール松本 アクセス案内（営業時間・施設情報もこちら）",
    mhlwId: null,
    mhlwKind: null,
    nearestStopNames: ["日ノ出町", "秀峰学校前"],
    walkingAccessBasis:
      "施設公式のバスアクセス案内および松本市公式路線図に基づき、タウンスニーカー東コースの「日ノ出町」（イオンモール最寄り標記あり）および各線の「秀峰学校前」を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "営業時間・専門店街の休業日は転載していません。お出かけ前に公式アクセス・店舗案内をご確認ください。",
  },
  {
    id: "icity21",
    name: "アイシティ21（井上アイシティ21）",
    category: "shopping",
    areaLabel: "山形村（南西エリア）",
    fallbackAddress: "長野県東筑摩郡山形村7977",
    officialUrl: "https://www.inouedp.co.jp/access/",
    officialUrlLabel:
      "井上アイシティ21 アクセス案内（営業時間・休館日もこちら）",
    mhlwId: null,
    mhlwKind: null,
    nearestStopNames: ["アイシティ２１前", "アイシティ２１"],
    walkingAccessBasis:
      "施設公式のアクセス案内および松本市公式路線図に基づき、山形線の「アイシティ２１前」と地域連携バス（南松本・山形線／村井・山形線／朝日・波田線）の「アイシティ２１」を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "営業時間・休館日は転載していません。お出かけ前に公式アクセス案内をご確認ください。",
  },
  {
    id: "aeon-minami-matsumoto",
    name: "イオン南松本店",
    category: "shopping",
    areaLabel: "双葉（南松本エリア）",
    fallbackAddress: "長野県松本市双葉5-20",
    officialUrl:
      "https://www.aeon.com/store/%E3%82%A4%E3%82%AA%E3%83%B3/%E3%82%A4%E3%82%AA%E3%83%B3%E5%8D%97%E6%9D%BE%E6%9C%AC%E5%BA%97/",
    officialUrlLabel: "イオン南松本店 店舗案内（営業時間・アクセスもこちら）",
    mhlwId: null,
    mhlwKind: null,
    nearestStopNames: ["イオン南松本"],
    walkingAccessBasis:
      "店舗公式案内および松本市公式路線図（南部循環線・南松本・山形線）に基づき、敷地近接の「イオン南松本」停留所を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "営業時間・売場ごとの営業状況は転載していません。お出かけ前に公式店舗案内をご確認ください。",
  },
  {
    id: "tsuruya-namiyanagi",
    name: "ツルヤ 並柳店",
    category: "shopping",
    areaLabel: "並柳",
    fallbackAddress: "長野県松本市並柳2-13-1",
    officialUrl: "https://www.tsuruya-corp.co.jp/store/namiyanagi/",
    officialUrlLabel: "ツルヤ 並柳店 店舗案内（営業時間・休業日もこちら）",
    mhlwId: null,
    mhlwKind: null,
    nearestStopNames: ["ツルヤ並柳店"],
    walkingAccessBasis:
      "店舗公式案内および松本市公式路線図（中山線）に基づき、「ツルヤ並柳店」停留所を案内しています（実測徒歩距離は未計測・直線距離非表示）。",
    hoursNotice:
      "営業時間・店休日は転載していません。お出かけ前に公式店舗案内をご確認ください。",
  },
];

export const OFFICIAL_DAYTIME_LINKS = {
  matsumotoRouteAndTimetable:
    "https://www.city.matsumoto.nagano.jp/soshiki/222/3237.html",
  alpicoServiceAlerts:
    "https://www.alpico.co.jp/traffic/trafficinfo/matsumoto/",
  guruttoBusLocation:
    "https://www.city.matsumoto.nagano.jp/soshiki/224/121490.html",
  matsumotoGtfsPage:
    "https://www.city.matsumoto.nagano.jp/soshiki/222/88191.html",
  mhlwOpenDataPage:
    "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html",
} as const;

export const NON_GTFS_TRANSIT_ITEMS: readonly NonGtfsTransit[] = [
  {
    id: "jr-shinonoi-oito",
    name: "JR篠ノ井線・大糸線",
    categoryLabel: "鉄道（JR東日本）",
    description:
      "松本駅〜南松本駅・村井駅・平田駅や島内・梓橋方面などの鉄道区間は GTFS-JP（路線バス）に含まれません。",
    officialUrl:
      "https://www.jreast.co.jp/estation/station/info.aspx?StationCd=1445",
  },
  {
    id: "alpico-kamikochi-rail",
    name: "アルピコ交通 上高地線（電車）",
    categoryLabel: "鉄道（私鉄）",
    description:
      "松本駅〜波田駅・新島々駅などを結ぶ上高地線電車は本ページの検索対象外です。",
    officialUrl: "https://www.alpico.co.jp/traffic/rail/",
  },
  {
    id: "alpico-express-shuttle",
    name: "アルピコ交通 高速バス・上高地/乗鞍シャトルバス",
    categoryLabel: "高速・観光路線バス",
    description:
      "高速バスや上高地・乗鞍山頂シャトルなどの観光路線は GTFS-JP に含まれません。",
    officialUrl: "https://www.alpico.co.jp/traffic/local/kamikochi/",
  },
  {
    id: "shiojiri-step-kun",
    name: "塩尻市地域振興バス（すてっぷくん）",
    categoryLabel: "近隣自治体コミュニティバス",
    description:
      "塩尻市側からの接続や市境を越える地域振興バス路線は、松本市 GTFS-JP の収録対象外です。",
    officialUrl: "https://www.city.shiojiri.lg.jp/soshiki/36/3271.html",
  },
  {
    id: "noruto-matsumoto",
    name: "AIデマンド交通「のるーと松本」",
    categoryLabel: "予約型オンデマンド交通",
    description:
      "予約制・エリア運行型のオンデマンド交通であり、時刻表固定の GTFS-JP には含まれません。",
    officialUrl: "https://www.city.matsumoto.nagano.jp/soshiki/222/102561.html",
  },
];
