import {
  type CarFreeAnswers,
  type CarFreeDiagnosisOutput,
  type DistrictDiagnosisResult,
  formatReturnCriteriaLabel,
  formatTrips,
} from "./car-free-check-engine";
import type { CarFreeStopStats } from "./car-free-check-schema";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style = "",
  text = "",
) {
  const node = document.createElement(tag);
  node.className = style;
  node.textContent = text;
  return node;
}
const action =
  "inline-flex items-center justify-center min-h-11 rounded-xl border border-alps-200 bg-white px-3 py-2 text-sm font-bold text-alps-900 hover:bg-alps-50";
function link(label: string, url: string) {
  const node = el("a", action, label);
  node.href = url;
  if (url.startsWith("https:")) {
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    node.append(" ↗");
  }
  return node;
}
function directions(origin: string, destination: string) {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: `松本市 ${origin}`, destination, travelmode: "transit" })}`;
}
export function stopLinks(stop: CarFreeStopStats, a: CarFreeAnswers) {
  const links = el("div", "flex flex-wrap gap-2");
  const name = encodeURIComponent(stop.name);
  if (["daytime", "all"].includes(a.weekdayUsage) || a.transitMode === "local")
    links.append(
      link(
        stop.daytimeCovered
          ? "病院・お店への往復を調べる"
          : "日中往復案内の対象外・公式案内を見る",
        `/daytime-bus/?origin=${name}`,
      ),
    );
  if (a.transitMode !== "local") {
    if (a.returnTime !== "any")
      links.append(
        link(
          "松本駅からの帰り道を調べる",
          directions("松本駅", `松本市 ${stop.name} バス停`),
        ),
      );
    links.append(
      link("松本駅への行き方", directions(`${stop.name} バス停`, "松本駅")),
    );
  }
  links.append(link(`${stop.name}発の終バス`, `/last-bus/?stop=${name}`));
  return links;
}
function summary(item: DistrictDiagnosisResult, a: CarFreeAnswers) {
  const stop = item.topStops[0]?.stop;
  if (!stop)
    return "地区内に対象のバス停がありません。鉄道や隣の地区のバス停をご確認ください。";
  const failed = item.criteria.filter((c) => c.status !== "ok");
  if (failed.length)
    return `要確認：${failed.map((c) => c.label).join("・")}。${failed.some((c) => c.id === "return") ? "希望時刻に出発できない日があります。" : "運行日や本数を確認しましょう。"}`;
  const first =
    a.weekdayUsage === "low"
      ? ""
      : a.weekdayUsage === "daytime"
        ? `平日の日中に${formatTrips(stop.weekdayDaytimeOneWayTrips)}あり、買い物や通院の候補です。`
        : `平日の朝に${formatTrips(stop.weekdayMorningOneWayTrips)}あり、通勤・通学の候補です。`;
  if (a.returnTime !== "any")
    return `${first}${a.transitMode === "local" ? "停留所" : "松本駅周辺"}から希望時刻以降に出る便があります。`;
  if (a.weekendUsage !== "none")
    return `${first}${a.weekendUsage === "both" ? "土日とも" : a.weekendUsage === "sun" ? "日曜も" : "土曜も"}バスが運行しています。`;
  return first || "平日のバスの本数が希望の目安を満たしています。";
}
type ShowMap = (stop?: string) => void;
function mapButton(show: ShowMap, name?: string) {
  const btn = el(
    "button",
    action,
    name ? "地図で場所を見る" : "地図・住所から探す",
  );
  btn.type = "button";
  btn.onclick = () => show(name);
  return btn;
}
function card(item: DistrictDiagnosisResult, a: CarFreeAnswers, show: ShowMap) {
  const d = item.district;
  const stop = item.topStops[0]?.stop;
  const node = el(
    "article",
    "rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3 text-sm leading-relaxed",
  );
  const label = el(
    "div",
    "flex flex-wrap gap-2 items-center justify-between text-slate-600",
    d.areaTypeLabel,
  );
  label.append(
    el(
      "strong",
      item.rank === "high" ? "text-emerald-800" : "text-alps-800",
      item.rankLabel,
    ),
  );
  const title = el("div");
  title.append(
    el("h3", "font-bold text-xl text-slate-950", d.displayName),
    el("p", "text-slate-600", d.landmark),
  );
  const alert = item.criteria.some((c) => c.status !== "ok");
  node.append(
    label,
    title,
    el(
      "p",
      alert
        ? "rounded-lg bg-amber-50 text-amber-950 p-3 font-semibold"
        : "text-emerald-900 font-semibold",
      summary(item, a),
    ),
  );
  if (stop)
    node.append(el("p", "text-base font-bold", `代表のバス停：${stop.name}`));
  const checks = el(
    "dl",
    "divide-y divide-slate-100 border-y border-slate-100",
  );
  for (const c of item.criteria) {
    const ok = c.status === "ok";
    const row = el("div", "grid grid-cols-[minmax(7rem,35%)_1fr] gap-2 py-2");
    row.append(
      el(
        "dt",
        ok ? "font-semibold text-emerald-800" : "font-bold text-amber-900",
        `${ok ? "✓" : "△"} ${c.label}`,
      ),
      el("dd", "tabular-nums", c.detail),
    );
    checks.append(row);
  }
  node.append(checks);
  for (const w of item.warnings) node.append(el("p", "text-amber-900", w));
  if (stop) {
    node.append(
      el(
        "p",
        "text-slate-700",
        `条件に近いバス停：${d.stopCount}か所中${item.matchedStopCount}か所`,
      ),
    );
    const links = stopLinks(stop, a);
    links.prepend(mapButton(show, stop.name));
    node.append(links);
  }
  if (a.transitMode === "with_rail") {
    const rail = el("div", "flex flex-wrap gap-2");
    if (stop)
      rail.append(
        link(
          "近くの駅を探す",
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`松本市 ${stop.name} 周辺の鉄道駅`)}`,
        ),
      );
    rail.append(
      link("JR東日本の時刻表", "https://www.jreast-timetable.jp/"),
      link("上高地線の時刻表", "https://www.alpico.co.jp/traffic/rail/"),
    );
    node.append(rail);
  }
  const details = el("details", "border-t border-slate-200 pt-3");
  details.append(
    el(
      "summary",
      "font-bold text-alps-900 cursor-pointer",
      `診断の詳細・地域情報（交通条件の一致度 ${item.matchPercent}点）`,
    ),
  );
  for (const { stop: s, stopMatchPercent } of item.topStops) {
    const row = el("div", "py-3 space-y-1 border-b border-slate-100");
    row.append(
      el("strong", "", `${s.name}（${stopMatchPercent}点）`),
      el(
        "p",
        "",
        `平日${formatTrips(s.weekdayOneWayTrips)}・土曜${s.saturdayOneWayTrips}便・日曜${s.sundayOneWayTrips}便`,
      ),
      el(
        "p",
        "",
        `${a.transitMode === "local" ? "停留所" : "松本駅周辺"}の最終発：${formatReturnCriteriaLabel(s, a)}`,
      ),
      mapButton(show, s.name),
    );
    details.append(row);
  }
  const more = el("div", "flex flex-wrap gap-2 pt-3");
  more.append(
    link("地域の施設や特徴", "/area-compare/"),
    link("地域の掲示板", d.officialLinks.chikuInfoUrl),
    link("ハザードマップ", d.officialLinks.hazardMapPageUrl),
  );
  details.append(more);
  node.append(details);
  return node;
}

let disposeMap: (() => void) | undefined;
export function renderDiagnosisResult(
  root: HTMLElement,
  out: CarFreeDiagnosisOutput,
  sample: boolean,
) {
  disposeMap?.();
  const headline = el(
    "div",
    "rounded-2xl bg-alps-50 p-4 space-y-2 text-sm leading-relaxed",
  );
  const candidates = out.topMatches
    .filter((i) => i.matchPercent >= (out.highMatchCount ? 80 : 60))
    .slice(0, 3);
  headline.append(
    el(
      "h2",
      "text-xl font-bold text-alps-950",
      `${sample ? "診断例：" : ""}${out.headline}`,
    ),
  );
  if (candidates.length)
    headline.append(
      el(
        "p",
        "font-semibold",
        `候補：${candidates.map((i) => i.district.displayName).join("・")}`,
      ),
    );
  headline.append(
    el(
      "p",
      "",
      "バスの運行状況から見た目安です。同じ地区でも最寄りのバス停で利便性が変わります。",
    ),
  );
  if (out.answers.transitMode === "with_rail")
    headline.append(
      el(
        "p",
        "",
        "鉄道は地区内の駅・路線を考慮します。終電や本数は公式時刻表をご確認ください。",
      ),
    );
  if (out.answers.returnTime !== "any")
    headline.append(
      el(
        "p",
        "",
        `最終便は${out.answers.transitMode === "local" ? "停留所" : "松本駅周辺"}の出発時刻です。平日は曜日によって早まる場合があります。`,
      ),
    );
  document.getElementById("diagnosis-headline")?.replaceChildren(headline);
  const nav = el("div", "flex flex-wrap gap-2");
  const list = el("div", "space-y-4");
  const mapPanel = el("div", "space-y-3 scroll-mt-24");
  mapPanel.hidden = true;
  let controller:
    | ReturnType<typeof import("./car-free-map").createMap>
    | undefined;
  let disposed = false;
  disposeMap = () => {
    disposed = true;
    controller?.remove();
  };
  const show: ShowMap = async (name) => {
    mapPanel.hidden = false;
    list.hidden = true;
    try {
      const { createMap } = await import("./car-free-map");
      if (disposed || mapPanel.hidden) return;
      controller ??= createMap(mapPanel, out);
      controller.show(name);
    } catch {
      mapPanel.replaceChildren(
        el(
          "p",
          "",
          "地図を読み込めませんでした。一覧で停留所をご確認ください。",
        ),
      );
    }
    nav.scrollIntoView({ block: "start" });
  };
  nav.classList.add("scroll-mt-20");
  const top = el("button", action, "一覧で見る");
  top.type = "button";
  top.onclick = () => {
    list.hidden = false;
    mapPanel.hidden = true;
  };
  const all = el(
    "details",
    "rounded-xl bg-white p-4 border border-slate-200 scroll-mt-20",
  );
  all.append(
    el(
      "summary",
      "cursor-pointer font-bold text-alps-900",
      `全${out.allResults.length}地区を比較する`,
    ),
  );
  const compare = el("button", action, `全${out.allResults.length}地区を比較`);
  compare.type = "button";
  compare.onclick = () => {
    top.click();
    all.open = true;
    all.scrollIntoView();
  };
  nav.append(top, mapButton(show), compare);
  list.append(el("h2", "text-lg font-bold", "希望条件に近い順に5地区"));
  for (const item of out.topMatches) list.append(card(item, out.answers, show));
  for (const item of out.allResults) {
    const row = el("details", "py-3 border-b border-slate-200");
    const heading = el("summary", "cursor-pointer text-sm leading-relaxed");
    heading.append(
      el(
        "strong",
        "text-base",
        `${item.district.displayName}　${item.matchPercent}点`,
      ),
      el("span", "block text-slate-600", item.district.landmark),
    );
    const s = item.topStops[0]?.stop;
    if (s)
      heading.append(
        el(
          "span",
          "block",
          `${s.name}｜平日${formatTrips(s.weekdayOneWayTrips)}・土曜${s.saturdayOneWayTrips}便・日曜${s.sundayOneWayTrips}便`,
        ),
        el(
          "span",
          "block",
          `最終発：${formatReturnCriteriaLabel(s, out.answers)}`,
        ),
      );
    else
      heading.append(
        `地区内バス停なし・${item.district.stations.map((s) => `${s.name}駅`).join("・")}`,
      );
    row.append(heading);
    row.ontoggle = () => {
      if (row.open && row.childElementCount === 1)
        row.append(card(item, out.answers, show));
    };
    all.append(row);
  }
  list.append(all);
  root.replaceChildren(nav, mapPanel, list);
}
