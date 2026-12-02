import type {
  AreaComparisonView,
  ComparisonMetricRow,
} from "./area-compare-engine";
import { formatIntJa } from "./area-compare-engine";
import type {
  AreaCompareDataset,
  DistrictRecord,
  FacilitySummary,
} from "./area-compare-schema";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function externalLink(
  href: string,
  label: string,
  className: string,
): HTMLAnchorElement {
  const a = el("a", className, label);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function areaBadgeClass(areaType: DistrictRecord["areaType"]): string {
  if (areaType === "central") {
    return "bg-alps-100 text-alps-900 ring-alps-200";
  }
  if (areaType === "suburban") {
    return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  }
  return "bg-amber-50 text-amber-800 ring-amber-200";
}

function availabilityBadge(
  availability: "available" | "zero" | "missing",
): HTMLElement | null {
  if (availability === "available") return null;
  if (availability === "missing") {
    return el(
      "span",
      "inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200",
      "未公表・欠損",
    );
  }
  return el(
    "span",
    "inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200",
    "該当0件",
  );
}

function renderDistrictHeaderCard(
  roleLabel: string,
  accentClass: string,
  d: DistrictRecord,
): HTMLElement {
  const card = el(
    "div",
    `min-w-0 rounded-2xl border bg-white p-5 ${accentClass}`,
  );
  const top = el("div", "flex flex-wrap items-center justify-between gap-2");
  top.append(
    el(
      "span",
      "font-mono text-xs font-semibold tracking-wider text-alps-700",
      roleLabel,
    ),
    el(
      "span",
      `inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${areaBadgeClass(d.areaType)}`,
      `${d.areaTypeLabel} / ${d.blockName}`,
    ),
  );
  const title = el(
    "h3",
    "mt-2 text-xl font-bold tracking-tight text-slate-900",
    d.displayName,
  );
  const meta = el(
    "p",
    "mt-1 text-xs text-slate-600",
    `人口 ${formatIntJa(d.population.total)}人・${formatIntJa(d.population.households)}世帯・町会数 ${d.population.chokaiCount}（${d.population.asOfDate}現在）`,
  );
  const links = el("div", "mt-3 flex flex-wrap gap-2");
  links.append(
    externalLink(
      d.officialLinks.chikuInfoUrl,
      "市の地区ページ（地域の掲示板）↗",
      "inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-alps-800 transition hover:border-alps-400 hover:bg-alps-50",
    ),
    externalLink(
      d.officialLinks.migrationAreaUrl,
      `${d.migrationPortalArea.label} ↗`,
      "inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-alps-400 hover:text-alps-900",
    ),
  );
  card.append(top, title, meta, links);
  return card;
}

function renderMetricCell(
  cell: ComparisonMetricRow["cellA"],
  slotLabel: string,
  districtName: string,
): HTMLElement {
  const wrap = el("div", "min-w-0 rounded-xl bg-slate-50/80 p-3.5");
  const head = el("div", "flex flex-wrap items-center justify-between gap-1.5");
  head.append(
    el(
      "span",
      "text-[11px] font-semibold text-slate-500",
      `${slotLabel}: ${districtName}`,
    ),
  );
  const badge = availabilityBadge(cell.availability);
  if (badge) head.append(badge);

  const primary = el(
    "p",
    "mt-1 text-base font-bold text-slate-900 break-words",
    cell.primary,
  );
  wrap.append(head, primary);

  if (cell.secondary) {
    wrap.append(
      el(
        "p",
        "mt-1 text-xs leading-relaxed text-slate-600 break-words",
        cell.secondary,
      ),
    );
  }
  if (cell.note) {
    wrap.append(
      el(
        "p",
        "mt-1.5 text-[11px] leading-relaxed text-amber-800 bg-amber-50/80 rounded-lg px-2 py-1",
        cell.note,
      ),
    );
  }
  return wrap;
}

function renderMetricRowsSection(
  title: string,
  subtitle: string,
  rows: readonly ComparisonMetricRow[],
  districtA: DistrictRecord,
  districtB: DistrictRecord,
): HTMLElement {
  const section = el(
    "section",
    "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6",
  );
  const header = el(
    "div",
    "flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3",
  );
  header.append(
    el("h3", "text-lg font-bold tracking-tight text-slate-900", title),
    el("p", "text-xs text-slate-500", subtitle),
  );
  section.append(header);

  const list = el("div", "mt-4 divide-y divide-slate-100");
  for (const row of rows) {
    const item = el("div", "py-4 first:pt-0 last:pb-0");
    const rowTop = el(
      "div",
      "flex flex-wrap items-center justify-between gap-2",
    );
    const labelBlock = el("div", "min-w-0");
    labelBlock.append(
      el("h4", "text-sm font-bold text-slate-900", row.label),
      el("p", "text-[11px] text-slate-500", row.definitionNote),
    );
    const metaRight = el("div", "flex flex-wrap items-center gap-1.5");
    metaRight.append(
      el(
        "span",
        "rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600",
        row.periodLabel,
      ),
    );
    if (row.neutralDiff) {
      metaRight.append(
        el(
          "span",
          "rounded-full bg-alps-50 px-2.5 py-0.5 text-[11px] font-medium text-alps-800 ring-1 ring-alps-200",
          row.neutralDiff,
        ),
      );
    }
    rowTop.append(labelBlock, metaRight);

    const grid = el("div", "mt-3 grid gap-3 sm:grid-cols-2");
    grid.append(
      renderMetricCell(row.cellA, "候補A", districtA.displayName),
      renderMetricCell(row.cellB, "候補B", districtB.displayName),
    );
    item.append(rowTop, grid);
    list.append(item);
  }
  section.append(list);
  return section;
}

function renderAgeBarCard(roleLabel: string, d: DistrictRecord): HTMLElement {
  const card = el("div", "min-w-0 rounded-xl border border-slate-200 p-4");
  card.append(
    el(
      "p",
      "text-xs font-bold text-slate-900",
      `${roleLabel}: ${d.displayName}（${d.population.asOfDate}現在）`,
    ),
  );
  const bar = el(
    "div",
    "mt-2.5 flex h-4 w-full overflow-hidden rounded-full bg-slate-100",
  );
  const seg1 = el("div", "bg-sky-500");
  seg1.style.width = `${d.population.ageGroups.youthPct}%`;
  seg1.title = `0〜14歳 ${d.population.ageGroups.youthPct}%`;
  const seg2 = el("div", "bg-alps-500");
  seg2.style.width = `${d.population.ageGroups.workingPct}%`;
  seg2.title = `15〜64歳 ${d.population.ageGroups.workingPct}%`;
  const seg3 = el("div", "bg-amber-500");
  seg3.style.width = `${d.population.ageGroups.elderlyPct}%`;
  seg3.title = `65歳以上 ${d.population.ageGroups.elderlyPct}%`;
  bar.append(seg1, seg2, seg3);

  const legend = el(
    "div",
    "mt-2.5 grid grid-cols-3 gap-2 text-[11px] text-slate-700",
  );
  legend.append(
    el(
      "div",
      "min-w-0",
      `年少(0-14): ${d.population.ageGroups.youthPct.toFixed(1)}% (${formatIntJa(d.population.ageGroups.youth0to14)}人)`,
    ),
    el(
      "div",
      "min-w-0",
      `生産(15-64): ${d.population.ageGroups.workingPct.toFixed(1)}% (${formatIntJa(d.population.ageGroups.working15to64)}人)`,
    ),
    el(
      "div",
      "min-w-0",
      `老年(65+): ${d.population.ageGroups.elderlyPct.toFixed(1)}% (${formatIntJa(d.population.ageGroups.elderly65Plus)}人)`,
    ),
  );
  card.append(bar, legend);
  return card;
}

function renderFacilityList(
  heading: string,
  items: readonly FacilitySummary[],
  emptyText: string,
): HTMLElement {
  const wrap = el("div", "space-y-1.5");
  wrap.append(el("h5", "text-xs font-bold text-alps-900", heading));
  if (items.length === 0) {
    wrap.append(el("p", "text-xs text-slate-500", emptyText));
    return wrap;
  }
  const ul = el("ul", "space-y-1 text-xs text-slate-700");
  for (const item of items) {
    const li = el("li", "rounded-lg bg-slate-50 px-2.5 py-1.5");
    const line = el(
      "p",
      "font-medium text-slate-900",
      `${item.name}（${item.address}）`,
    );
    li.append(line);
    if (item.hoursSummary) {
      li.append(el("p", "text-[11px] text-slate-500", item.hoursSummary));
    }
    ul.append(li);
  }
  wrap.append(ul);
  return wrap;
}

function renderTransitDetailCard(
  roleLabel: string,
  d: DistrictRecord,
  dataset: AreaCompareDataset,
): HTMLElement {
  const card = el(
    "div",
    "min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5",
  );
  card.append(
    el(
      "h4",
      "text-base font-bold text-slate-900",
      `${roleLabel}: ${d.displayName}の駅・バス停内訳`,
    ),
  );

  // Stations
  const stBlock = el("div", "space-y-1.5");
  stBlock.append(
    el(
      "h5",
      "text-xs font-bold text-alps-900",
      `鉄道駅（${d.transit.stations.length}駅 / ${dataset.periods.railwayYear}）`,
    ),
  );
  if (d.transit.stations.length === 0) {
    stBlock.append(
      el(
        "p",
        "text-xs text-slate-600",
        d.transit.railCoverageNote ?? "地区内に鉄道駅はありません。",
      ),
    );
  } else {
    const ul = el("ul", "space-y-1.5 text-xs");
    for (const st of d.transit.stations) {
      const li = el("li", "rounded-lg bg-slate-50 px-3 py-2");
      li.append(
        el(
          "p",
          "font-semibold text-slate-900",
          `${st.name}駅（${st.lines.join("・")} / ${st.operators.join("・")}）`,
        ),
      );
      if (st.boundaryNote) {
        li.append(
          el("p", "mt-0.5 text-[11px] text-amber-800", st.boundaryNote),
        );
      }
      ul.append(li);
    }
    stBlock.append(ul);
  }
  card.append(stBlock);

  // Bus routes & stops
  const busBlock = el("div", "space-y-2");
  busBlock.append(
    el(
      "h5",
      "text-xs font-bold text-alps-900",
      `ぐるっとまつもとバス（${d.transit.busStopCount}停留所・${d.transit.busRouteCount}系統 / ${dataset.periods.gtfsValidFrom}〜）`,
    ),
  );
  if (d.transit.busStopCount === 0) {
    busBlock.append(
      el(
        "p",
        "text-xs text-slate-600",
        d.transit.busCoverageNote ?? "GTFS-JP対象路線の停留所はありません。",
      ),
    );
  } else {
    const routeWrap = el("div", "flex flex-wrap gap-1.5");
    for (const r of d.transit.busRoutes) {
      routeWrap.append(
        el(
          "span",
          "rounded-full bg-alps-50 px-2.5 py-0.5 text-[11px] font-medium text-alps-800 ring-1 ring-alps-200",
          r,
        ),
      );
    }
    busBlock.append(routeWrap);

    const topStops = d.transit.busStops.slice(0, 8);
    const stopChips = el("p", "text-xs leading-relaxed text-slate-700");
    stopChips.textContent = `主な停留所: ${topStops.map((s) => `${s.name}(${s.routeCount}系統)`).join("、")}`;
    busBlock.append(stopChips);

    if (d.transit.busStops.length > 8) {
      const details = el("details", "rounded-lg border border-slate-200 p-2.5");
      details.append(
        el(
          "summary",
          "cursor-pointer text-xs font-semibold text-alps-800",
          `全 ${d.transit.busStops.length} 停留所を表示`,
        ),
      );
      const allList = el(
        "p",
        "mt-2 text-xs leading-relaxed text-slate-600",
        d.transit.busStops
          .map((s) => `${s.name}（${s.routes.join("・")}）`)
          .join(" ／ "),
      );
      details.append(allList);
      busBlock.append(details);
    }
  }
  const lastBusLink = el(
    "a",
    "inline-flex items-center text-xs font-semibold text-alps-700 hover:underline",
    "停留所ごとの最終バス時刻を確認（/last-bus/） →",
  );
  lastBusLink.href = "/last-bus/";
  busBlock.append(lastBusLink);
  card.append(busBlock);

  return card;
}

function renderFacilitiesDetailCard(
  roleLabel: string,
  d: DistrictRecord,
): HTMLElement {
  const card = el(
    "div",
    "min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5",
  );
  card.append(
    el(
      "h4",
      "text-base font-bold text-slate-900",
      `${roleLabel}: ${d.displayName}の公共施設`,
    ),
  );
  card.append(
    renderFacilityList(
      `市立図書館（${d.facilities.counts.libraries}館）`,
      d.facilities.items.libraries,
      "地区内に市立図書館はありません（市内他館も利用できます）。",
    ),
    renderFacilityList(
      `公民館（${d.facilities.counts.kominkan}館）`,
      d.facilities.items.kominkan,
      "掲載データなし",
    ),
    renderFacilityList(
      `福祉ひろば（${d.facilities.counts.welfarePlazas}箇所）`,
      d.facilities.items.welfarePlazas,
      "該当なし",
    ),
    renderFacilityList(
      `市役所・支所・出張所（${d.facilities.counts.branchOffices}箇所）`,
      d.facilities.items.branchOffices,
      "地区内に支所等はありません（本庁・他支所等を利用）。",
    ),
    renderFacilityList(
      `市立小中学校（小学校 ${d.facilities.counts.elementarySchools}・中学校 ${d.facilities.counts.juniorHighSchools}）`,
      d.facilities.items.schools,
      "地区内に所在校なし（通学区域は町会別に指定されます）。",
    ),
  );

  if (d.facilities.items.parksSample.length > 0) {
    card.append(
      el(
        "p",
        "text-xs text-slate-600",
        `公園・緑地（計 ${d.facilities.counts.parks}箇所）例: ${d.facilities.items.parksSample.join("、")}`,
      ),
    );
  }
  return card;
}

function renderOfficialLinksCard(
  roleLabel: string,
  d: DistrictRecord,
): HTMLElement {
  const card = el(
    "div",
    "min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-5",
  );
  card.append(
    el(
      "h4",
      "text-base font-bold text-slate-900",
      `${roleLabel}: ${d.displayName}の公式情報・防災情報`,
    ),
  );

  const linkList = el("div", "space-y-2 text-xs");
  linkList.append(
    externalLink(
      d.officialLinks.chikuInfoUrl,
      `松本市「地域の掲示板」${d.displayName}ページ ↗`,
      "flex min-h-[44px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-semibold text-alps-900 transition hover:border-alps-400 hover:bg-alps-50",
    ),
    externalLink(
      d.officialLinks.migrationAreaUrl,
      `移住定住ポータル：${d.migrationPortalArea.label} ↗`,
      "flex min-h-[44px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-semibold text-alps-900 transition hover:border-alps-400 hover:bg-alps-50",
    ),
    externalLink(
      d.officialLinks.disasterKarteUrl,
      `${d.displayName} 地区別防災カルテ（PDF） ↗`,
      "flex min-h-[44px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-medium text-slate-800 transition hover:border-alps-400 hover:bg-alps-50",
    ),
  );

  if (d.officialLinks.disasterKarteExtraUrl) {
    linkList.append(
      externalLink(
        d.officialLinks.disasterKarteExtraUrl,
        `${d.displayName} 地区別防災カルテ（その2・PDF） ↗`,
        "flex min-h-[44px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-medium text-slate-800 transition hover:border-alps-400 hover:bg-alps-50",
      ),
    );
  }

  const hazardBox = el(
    "div",
    "rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5",
  );
  hazardBox.append(
    el(
      "p",
      "text-[11px] font-bold text-slate-700",
      `${d.displayName} ハザードマップ（防災マップPDF）`,
    ),
  );
  const pdfList = el("div", "flex flex-wrap gap-1.5");
  for (const pdf of d.officialLinks.hazardMapPdfs) {
    pdfList.append(
      externalLink(
        pdf.url,
        `${pdf.label} ↗`,
        "inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-alps-800 transition hover:border-alps-400 hover:bg-alps-50",
      ),
    );
  }
  hazardBox.append(pdfList);
  linkList.append(hazardBox);

  card.append(linkList);
  return card;
}

/**
 * 比較結果ルート要素（`#comparison-root`）を比較ビューモデルの内容で安全に再描画する。
 */
export function renderComparisonRoot(
  root: HTMLElement,
  view: AreaComparisonView,
  dataset: AreaCompareDataset,
): void {
  const fragment = document.createDocumentFragment();

  // 1. Cautions
  const cautionBox = el(
    "aside",
    "rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950",
  );
  cautionBox.append(
    el(
      "p",
      "font-bold text-amber-900",
      "比較にあたっての前提とご注意（ランキング・家賃推定なし）",
    ),
  );
  const cautionList = el("ul", "mt-1.5 list-disc space-y-1 pl-5");
  for (const c of view.cautions) {
    cautionList.append(el("li", undefined, c));
  }
  cautionBox.append(cautionList);
  fragment.append(cautionBox);

  // 2. District pair header cards
  const pairGrid = el("div", "grid gap-4 sm:grid-cols-2");
  pairGrid.append(
    renderDistrictHeaderCard("候補 A", "border-alps-300", view.districtA),
    renderDistrictHeaderCard("候補 B", "border-emerald-300", view.districtB),
  );
  fragment.append(pairGrid);

  // 3. Population & age bars
  fragment.append(
    renderMetricRowsSection(
      "1. 人口・世帯数・年齢構成・参考面積",
      `人口時点: ${dataset.periods.populationAsOf} / 面積参考: ${dataset.periods.areaAsOfYear}年`,
      view.populationRows,
      view.districtA,
      view.districtB,
    ),
  );

  const ageBarsGrid = el("div", "grid gap-4 sm:grid-cols-2");
  ageBarsGrid.append(
    renderAgeBarCard("候補 A", view.districtA),
    renderAgeBarCard("候補 B", view.districtB),
  );
  fragment.append(ageBarsGrid);

  // 4. Transit rows & detail cards
  fragment.append(
    renderMetricRowsSection(
      "2. 主な駅・バス停（交通アクセス参考）",
      `鉄道: ${dataset.periods.railwayYear} / バス: GTFS-JP ${dataset.periods.gtfsValidFrom}〜${dataset.periods.gtfsValidUntil}`,
      view.transitRows,
      view.districtA,
      view.districtB,
    ),
  );
  const transitDetailGrid = el("div", "grid gap-4 sm:grid-cols-2");
  transitDetailGrid.append(
    renderTransitDetailCard("候補 A", view.districtA, dataset),
    renderTransitDetailCard("候補 B", view.districtB, dataset),
  );
  fragment.append(transitDetailGrid);

  // 5. Facility rows & detail cards
  fragment.append(
    renderMetricRowsSection(
      "3. 図書館・公民館などの公共施設",
      `公共施設データ: ${dataset.periods.facilitiesPublishedAt}公開（一部 LinkData 補完）`,
      view.facilityRows,
      view.districtA,
      view.districtB,
    ),
  );
  const facilityDetailGrid = el("div", "grid gap-4 sm:grid-cols-2");
  facilityDetailGrid.append(
    renderFacilitiesDetailCard("候補 A", view.districtA),
    renderFacilitiesDetailCard("候補 B", view.districtB),
  );
  fragment.append(facilityDetailGrid);

  // 6. Official links & hazard info per district
  const linksSection = el("section", "space-y-4");
  linksSection.append(
    el(
      "h3",
      "text-lg font-bold tracking-tight text-slate-900",
      "4. 各地区の公式情報・ハザードマップ・防災カルテ",
    ),
  );
  const linksGrid = el("div", "grid gap-4 sm:grid-cols-2");
  linksGrid.append(
    renderOfficialLinksCard("候補 A", view.districtA),
    renderOfficialLinksCard("候補 B", view.districtB),
  );
  linksSection.append(linksGrid);
  fragment.append(linksSection);

  root.replaceChildren(fragment);
}
