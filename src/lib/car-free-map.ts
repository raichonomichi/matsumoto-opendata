import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import towns from "../data/car-free-towns.json";
import { el, stopLinks } from "./car-free-check-dom";
import {
  type CarFreeDiagnosisOutput,
  evaluateStopScore,
  formatReturnCriteriaLabel,
} from "./car-free-check-engine";

const colors = {
  high: "#047857",
  good: "#0369a1",
  caution: "#b45309",
  hard: "#475569",
};
const normalize = (str: string) =>
  str
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/^(長野県)?松本市/, "")
    .replace(/^大字/, "")
    .replace(/([一二三四五六七八九])丁目/g, (_, n: string) =>
      String("一二三四五六七八九".indexOf(n) + 1),
    );
const townName = (t: (typeof towns)[number]) => t.town + t.koaza;

export function createMap(panel: HTMLElement, out: CarFreeDiagnosisOutput) {
  const coords: Record<string, [number, number]> = JSON.parse(
    document.getElementById("stop-coordinates")?.textContent ?? "{}",
  );
  const stops = out.allResults.flatMap((item) =>
    item.district.stops.flatMap((stop) => {
      const point = coords[stop.name];
      if (!point) return [];
      return [
        {
          item,
          stop,
          point: L.latLng(point),
          score: evaluateStopScore(
            stop,
            out.answers,
            item.district.stations.length > 0,
          ),
        },
      ];
    }),
  );
  const form = el("form", "flex flex-wrap gap-2");
  const input = el(
    "input",
    "min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2",
  );
  input.placeholder = "例：深志1丁目";
  input.setAttribute("aria-label", "松本市内の住所・町名");
  input.autocomplete = "off";
  input.required = true;
  input.setAttribute("list", "matsumoto-towns");
  const options = el("datalist");
  options.id = "matsumoto-towns";
  for (const town of towns) options.append(el("option", "", townName(town)));
  const submit = el(
    "button",
    "rounded-xl bg-alps-900 px-4 py-2 font-bold text-white",
    "周辺を診断",
  );
  submit.type = "submit";
  form.append(input, options, submit);
  const info = el("p", "text-sm text-slate-700");
  info.setAttribute("role", "status");
  const canvas = el("div", "isolate h-96 rounded-xl");
  const nearby = el("div", "space-y-3");
  const credit = el("p", "text-sm text-slate-600", "町丁目の代表点：");
  for (const [label, url] of [
    [
      "Geolonia 住所データ（松本市を抽出）",
      "https://github.com/geolonia/japanese-addresses",
    ],
    [" CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/deed.ja"],
  ]) {
    const a = el("a", "underline", label);
    a.href = url;
    credit.append(a);
  }
  const legend = el("div", "flex flex-wrap gap-x-4 text-sm font-semibold");
  for (const [rank, label] of Object.entries({
    high: "希望条件に近い",
    good: "おおむね合う",
    caution: "注意",
    hard: "制約あり",
  })) {
    const key = el("span", "", `● ${label}`);
    key.style.color = colors[rank as keyof typeof colors];
    legend.append(key);
  }
  panel.append(
    el("h2", "font-bold text-lg", "住所や物件の近くのバス停を調べる"),
    el(
      "p",
      "text-sm",
      "住所検索は町丁目の代表点までです。物件の位置を地図でタップすると、近い順に3か所を表示します。入力した住所は外部に送信しません。",
    ),
    form,
    info,
    legend,
    el(
      "p",
      "text-sm",
      "色は地区の評価、大きな丸は70点以上のバス停です。バス停のない新村地区は町の代表点を表示します。",
    ),
    canvas,
    nearby,
    credit,
  );
  const map = L.map(canvas, {
    scrollWheelZoom: false,
    preferCanvas: true,
  }).setView([36.23, 137.97], 12);
  L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
    attribution:
      '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>',
    maxZoom: 18,
  }).addTo(map);
  let marker: L.CircleMarker | undefined;
  function select(point: L.LatLng, label: string) {
    marker?.remove();
    marker = L.circleMarker(point, {
      color: "#be123c",
      radius: 12,
      weight: 4,
      fill: false,
      interactive: false,
    }).addTo(map);
    map.setView(point, Math.max(15, map.getZoom()), { animate: false });
    info.textContent = `${label}からの直線距離です。徒歩経路は別途ご確認ください。`;
    nearby.replaceChildren();
    for (const {
      entry: { stop, item, score },
      distance,
    } of stops
      .map((entry) => ({ entry, distance: point.distanceTo(entry.point) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3)) {
      const row = el(
        "div",
        "space-y-2 rounded-xl bg-white border border-slate-200 p-3 text-sm",
      );
      row.append(
        el(
          "h3",
          "text-base font-bold",
          `${stop.name}（${item.district.displayName}）約${Math.round(distance)}m`,
        ),
        el(
          "p",
          "",
          `停留所の一致度 ${score}点｜${out.answers.transitMode === "local" ? "停留所" : "松本駅周辺"}の最終発：${formatReturnCriteriaLabel(stop, out.answers)}`,
        ),
        stopLinks(stop, out.answers),
      );
      nearby.append(row);
    }
  }
  for (const { point, item, stop, score } of stops) {
    const text = el(
      "span",
      "",
      `${item.district.displayName}・${stop.name}（${score}点）`,
    );
    L.circleMarker(point, {
      color: "white",
      weight: 1,
      fillColor: colors[item.rank],
      fillOpacity: 0.95,
      radius: score >= 70 ? 7 : 4,
    })
      .bindTooltip(text)
      .on("click", () => select(point, stop.name))
      .addTo(map);
  }
  const niimura = towns.find((t) => t.town === "大字新村");
  const district = out.allResults.find((r) => r.district.id === "niimura");
  if (niimura && district && !district.district.stopCount)
    L.circleMarker(niimura, { color: colors[district.rank] })
      .bindTooltip("新村地区（地区内バス停なし）")
      .addTo(map);
  map.on("click", (e) => select(e.latlng, "指定地点"));
  form.onsubmit = (e) => {
    e.preventDefault();
    const value = normalize(input.value);
    const matches = towns
      .filter((t) => value.startsWith(normalize(townName(t))))
      .sort((a, b) => townName(b).length - townName(a).length);
    const town = matches[0];
    if (!town) {
      info.textContent =
        "町丁目が見つかりません。候補から選ぶか地図をタップしてください。";
      nearby.replaceChildren();
      marker?.remove();
      return;
    }
    select(L.latLng(town), `${townName(town)}の代表点`);
  };
  return {
    remove: () => map.remove(),
    show(name?: string) {
      map.invalidateSize();
      const entry = stops.find((s) => s.stop.name === name);
      if (entry) select(entry.point, entry.stop.name);
      else {
        marker?.remove();
        info.textContent = "";
        nearby.replaceChildren();
        map.setView([36.23, 137.97], 12, { animate: false });
      }
    },
  };
}
