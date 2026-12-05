import type {
  AreaComparisonView,
  ComparisonMetricRow,
  ComparisonSummaryCell,
  ComparisonSummaryRow,
  NextCheckItem,
} from "./area-compare-engine";
import { formatIntJa } from "./area-compare-engine";
import { getDistrictLandmark } from "./area-compare-landmarks";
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
      "inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200 sm:text-[11px]",
      "未公表・欠損",
    );
  }
  return el(
    "span",
    "inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 sm:text-[11px]",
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
    `min-w-0 rounded-2xl border bg-white p-3.5 sm:p-5 ${accentClass}`,
  );
  const top = el("div", "flex flex-wrap items-center justify-between gap-1.5");
  top.append(
    el(
      "span",
      "font-mono text-[11px] font-semibold tracking-wider text-alps-700 sm:text-xs",
      roleLabel,
    ),
    el(
      "span",
      `inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 sm:px-2.5 sm:text-xs ${areaBadgeClass(d.areaType)}`,
      d.areaTypeLabel,
    ),
  );
  card.append(
    top,
    el(
      "h3",
      "mt-1.5 break-words text-base font-bold tracking-tight text-slate-900 sm:mt-2 sm:text-xl",
      d.displayName,
    ),
  );
  const landmark = getDistrictLandmark(d.id);
  if (landmark) {
    card.append(
      el(
        "p",
        "mt-0.5 break-words text-xs font-medium text-alps-800 sm:text-sm",
        landmark,
      ),
    );
  }
  card.append(
    el(
      "p",
      "mt-1 text-[11px] text-slate-500 sm:text-xs",
      `${d.blockName} / 町会数 ${d.population.chokaiCount}`,
    ),
  );
  return card;
}

function renderSummaryCell(
  cell: ComparisonSummaryCell,
  slotKey: "A" | "B",
  districtName: string,
): HTMLElement {
  const boxClass =
    slotKey === "A"
      ? "min-w-0 rounded-xl border border-alps-200/80 bg-alps-50/40 p-2.5 sm:p-3.5"
      : "min-w-0 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5 sm:p-3.5";
  const labelClass =
    slotKey === "A"
      ? "text-[11px] font-semibold text-alps-800"
      : "text-[11px] font-semibold text-emerald-800";

  const wrap = el("div", boxClass);
  const head = el("div", "flex flex-wrap items-center justify-between gap-1");
  head.append(el("span", labelClass, `${slotKey}: ${districtName}`));
  const badge = availabilityBadge(cell.availability);
  if (badge) head.append(badge);

  wrap.append(
    head,
    el(
      "p",
      "mt-1 break-words text-sm font-bold leading-snug text-slate-900 sm:text-base",
      cell.primary,
    ),
    el(
      "p",
      "mt-1 break-words text-[11px] leading-relaxed text-slate-600 sm:text-xs",
      cell.secondary,
    ),
  );
  return wrap;
}

function renderSummaryRow(
  row: ComparisonSummaryRow,
  districtA: DistrictRecord,
  districtB: DistrictRecord,
): HTMLElement {
  const item = el("div", "py-3.5 first:pt-0 last:pb-0 sm:py-4");
  const header = el(
    "div",
    "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1",
  );
  header.append(
    el("h4", "text-sm font-bold text-slate-900", row.label),
    el(
      "p",
      "rounded-md bg-amber-50/90 px-2 py-0.5 text-[11px] font-medium text-amber-900",
      `※${row.limitationNote}`,
    ),
  );
  const grid = el("div", "mt-2.5 grid grid-cols-2 gap-2 sm:gap-3");
  grid.append(
    renderSummaryCell(row.cellA, "A", districtA.displayName),
    renderSummaryCell(row.cellB, "B", districtB.displayName),
  );
  item.append(header, grid);
  return item;
}

function renderNextStepsBox(steps: readonly NextCheckItem[]): HTMLElement {
  const box = el(
    "div",
    "mt-5 rounded-2xl border-2 border-alps-200 bg-alps-50/70 p-4 sm:p-5",
  );
  box.append(
    el(
      "h4",
      "text-base font-bold tracking-tight text-alps-950",
      "このあと確かめること（現地・公式情報で確認）",
    ),
    el(
      "p",
      "mt-1 text-xs text-slate-600",
      "地区データの比較で見当をつけたら、候補物件ごとに次の3点を確認します。",
    ),
  );

  const list = el("ol", "mt-3 space-y-2.5");
  steps.forEach((step, idx) => {
    const li = el(
      "li",
      "flex items-start gap-3 rounded-xl border border-alps-100 bg-white/95 p-3",
    );
    li.append(
      el(
        "span",
        "mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-alps-800 text-xs font-bold text-white",
        String(idx + 1),
      ),
    );
    const body = el("div", "min-w-0 flex-1");
    body.append(
      el("p", "text-sm font-bold text-slate-900", step.title),
      el("p", "mt-0.5 text-xs leading-relaxed text-slate-600", step.detail),
    );
    if (step.href && step.linkLabel) {
      const link = step.isExternal
        ? externalLink(
            step.href,
            step.linkLabel,
            "mt-1.5 inline-flex items-center text-xs font-semibold text-alps-800 hover:underline",
          )
        : (() => {
            const a = el(
              "a",
              "mt-1.5 inline-flex items-center text-xs font-semibold text-alps-800 hover:underline",
              step.linkLabel,
            );
            a.href = step.href;
            return a;
          })();
      body.append(link);
    }
    li.append(body);
    list.append(li);
  });

  box.append(list);
  return box;
}

function renderSummaryAndNextStepsSection(
  view: AreaComparisonView,
): HTMLElement {
  const section = el(
    "section",
    "rounded-2xl border border-slate-200 bg-white p-4 sm:p-6",
  );
  const header = el(
    "div",
    "flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3",
  );
  header.append(
    el(
      "h3",
      "text-base font-bold tracking-tight text-slate-900 sm:text-lg",
      "まず見比べるポイント（駅・施設の名前で比較）",
    ),
    el(
      "p",
      "text-[11px] text-slate-500 sm:text-xs",
      "※件数より先に主な名前を表示しています",
    ),
  );
  section.append(header);

  const list = el("div", "mt-3.5 divide-y divide-slate-100 sm:mt-4");
  for (const row of view.summaryRows) {
    list.append(renderSummaryRow(row, view.districtA, view.districtB));
  }
  section.append(list, renderNextStepsBox(view.nextSteps));
  return section;
}

function renderMetricCell(
  cell: ComparisonMetricRow["cellA"],
  slotKey: "A" | "B",
  districtName: string,
): HTMLElement {
  const boxClass =
    slotKey === "A"
      ? "min-w-0 rounded-xl border border-alps-100 bg-slate-50/90 p-2.5 sm:p-3.5"
      : "min-w-0 rounded-xl border border-emerald-100 bg-slate-50/90 p-2.5 sm:p-3.5";
  const labelClass =
    slotKey === "A"
      ? "text-[11px] font-semibold text-alps-800"
      : "text-[11px] font-semibold text-emerald-800";

  const wrap = el("div", boxClass);
  const head = el("div", "flex flex-wrap items-center justify-between gap-1");
  head.append(el("span", labelClass, `${slotKey}: ${districtName}`));
  const badge = availabilityBadge(cell.availability);
  if (badge) head.append(badge);

  wrap.append(
    head,
    el(
      "p",
      "mt-1 break-words text-sm font-bold leading-snug text-slate-900 sm:text-base",
      cell.primary,
    ),
  );

  if (cell.secondary) {
    wrap.append(
      el(
        "p",
        "mt-1 break-words text-[11px] leading-relaxed text-slate-600 sm:text-xs",
        cell.secondary,
      ),
    );
  }
  if (cell.note) {
    wrap.append(
      el(
        "p",
        "mt-1.5 rounded-lg bg-amber-50/80 px-2 py-1 text-[11px] leading-relaxed text-amber-800",
        cell.note,
      ),
    );
  }
  return wrap;
}

function renderMetricRowsList(
  rows: readonly ComparisonMetricRow[],
  districtA: DistrictRecord,
  districtB: DistrictRecord,
  dataset: AreaCompareDataset,
): HTMLElement {
  const list = el("div", "divide-y divide-slate-100");
  for (const row of rows) {
    const item = el("div", "py-3.5 first:pt-0 last:pb-0 sm:py-4");
    const rowTop = el(
      "div",
      "flex flex-wrap items-start justify-between gap-2",
    );
    const labelBlock = el("div", "min-w-0 flex-1");
    const titleWrap = el(
      "div",
      "flex flex-wrap items-baseline gap-x-2.5 gap-y-1",
    );
    titleWrap.append(el("h4", "text-sm font-bold text-slate-900", row.label));
    if (row.limitationNote) {
      titleWrap.append(
        el(
          "span",
          "rounded-md bg-amber-50/90 px-2 py-0.5 text-[11px] font-medium text-amber-900",
          `※${row.limitationNote}`,
        ),
      );
    }
    labelBlock.append(
      titleWrap,
      el("p", "mt-0.5 text-[11px] text-slate-500", row.definitionNote),
    );

    if (row.id === "schools") {
      labelBlock.append(
        externalLink(
          dataset.officialLinks.schoolDistrictData,
          "学校別通学区域町会一覧（市オープンデータ） ↗",
          "mt-1 inline-flex items-center text-[11px] font-semibold text-alps-800 underline underline-offset-2 hover:text-alps-950",
        ),
      );
    }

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

    const grid = el("div", "mt-2.5 grid grid-cols-2 gap-2 sm:mt-3 sm:gap-3");
    grid.append(
      renderMetricCell(row.cellA, "A", districtA.displayName),
      renderMetricCell(row.cellB, "B", districtB.displayName),
    );
    item.append(rowTop, grid);
    list.append(item);
  }
  return list;
}

function renderMetricRowsSection(
  title: string,
  subtitle: string,
  rows: readonly ComparisonMetricRow[],
  districtA: DistrictRecord,
  districtB: DistrictRecord,
  dataset: AreaCompareDataset,
  sectionId?: string,
): HTMLElement {
  const section = el(
    "section",
    "scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6",
  );
  if (sectionId) section.id = sectionId;

  const header = el(
    "div",
    "flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3",
  );
  header.append(
    el(
      "h3",
      "text-base font-bold tracking-tight text-slate-900 sm:text-lg",
      title,
    ),
    el("p", "text-[11px] text-slate-500 sm:text-xs", subtitle),
  );
  const list = renderMetricRowsList(rows, districtA, districtB, dataset);
  list.classList.add("mt-4");
  section.append(header, list);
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
    li.append(
      el("p", "font-medium text-slate-900", `${item.name}（${item.address}）`),
    );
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
    "min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5",
  );
  card.append(
    el(
      "h4",
      "text-sm font-bold text-slate-900 sm:text-base",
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
      details.append(
        el(
          "p",
          "mt-2 text-xs leading-relaxed text-slate-600",
          d.transit.busStops
            .map((s) => `${s.name}（${s.routes.join("・")}）`)
            .join(" ／ "),
        ),
      );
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
    "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4",
  );
  card.append(
    el(
      "h4",
      "text-sm font-bold text-slate-900 sm:text-base",
      `${roleLabel}: ${d.displayName}の公共施設`,
    ),
  );
  card.append(
    renderFacilityList(
      `市立小中学校（小学校 ${d.facilities.counts.elementarySchools}・中学校 ${d.facilities.counts.juniorHighSchools}）`,
      d.facilities.items.schools,
      "地区内に所在校なし（通学区域は町会別に指定されます）。",
    ),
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
    "min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5",
  );
  card.append(
    el(
      "h4",
      "text-sm font-bold text-slate-900 sm:text-base",
      `${roleLabel}: ${d.displayName}の防災情報・公式情報`,
    ),
  );

  const hazardBox = el(
    "div",
    "space-y-1.5 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3",
  );
  hazardBox.append(
    el(
      "p",
      "text-[11px] font-bold text-slate-800",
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

  const linkList = el("div", "space-y-2 text-xs");
  linkList.append(
    hazardBox,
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
  );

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
  const wasPopulationOpen =
    root.querySelector<HTMLDetailsElement>("[data-population-details]")?.open ??
    false;

  const fragment = document.createDocumentFragment();

  // 0. Same-district notice
  if (view.isSameDistrict) {
    const sameAlert = el(
      "aside",
      "rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950",
    );
    sameAlert.append(
      el(
        "p",
        "font-bold text-amber-900",
        `現在、候補Aと候補Bの両方に「${view.districtA.displayName}」が選ばれています。別の地区を選ぶと違いを比較できます。`,
      ),
    );
    fragment.append(sameAlert);
  }

  // 1. District pair header cards (side-by-side even on mobile)
  const pairGrid = el("div", "grid grid-cols-2 gap-2.5 sm:gap-4");
  pairGrid.append(
    renderDistrictHeaderCard("候補 A", "border-alps-300", view.districtA),
    renderDistrictHeaderCard("候補 B", "border-emerald-300", view.districtB),
  );
  fragment.append(pairGrid);

  // 2. Top comparison summary (names first) + "このあと確かめること"
  fragment.append(renderSummaryAndNextStepsSection(view));

  // 3. Priority section 1: Transit
  fragment.append(
    renderMetricRowsSection(
      "1. 移動（駅・バス停）",
      `鉄道: ${dataset.periods.railwayYear} / バス: GTFS-JP ${dataset.periods.gtfsValidFrom}〜${dataset.periods.gtfsValidUntil}`,
      view.transitRows,
      view.districtA,
      view.districtB,
      dataset,
      "section-transit",
    ),
  );
  const transitDetailGrid = el("div", "grid gap-4 sm:grid-cols-2");
  transitDetailGrid.append(
    renderTransitDetailCard("候補 A", view.districtA, dataset),
    renderTransitDetailCard("候補 B", view.districtB, dataset),
  );
  fragment.append(transitDetailGrid);

  // 4. Priority section 2: Public facilities (schools & libraries first)
  fragment.append(
    renderMetricRowsSection(
      "2. 公共施設（学校・図書館・公民館など）",
      `公共施設データ: ${dataset.periods.facilitiesPublishedAt}公開（一部 LinkData 補完）`,
      view.facilityRows,
      view.districtA,
      view.districtB,
      dataset,
      "section-facilities",
    ),
  );
  const facilityDetails = el(
    "details",
    "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5",
  );
  facilityDetails.append(
    el(
      "summary",
      "cursor-pointer text-sm font-bold text-alps-900",
      `施設ごとの住所・開館時間一覧を見る（${view.districtA.displayName}・${view.districtB.displayName}）`,
    ),
  );
  const facilityDetailGrid = el("div", "mt-4 grid gap-4 sm:grid-cols-2");
  facilityDetailGrid.append(
    renderFacilitiesDetailCard("候補 A", view.districtA),
    renderFacilitiesDetailCard("候補 B", view.districtB),
  );
  facilityDetails.append(facilityDetailGrid);
  fragment.append(facilityDetails);

  // 5. Priority section 3: Disaster & Official links
  const linksSection = el("section", "scroll-mt-20 space-y-4");
  linksSection.id = "section-disaster";
  linksSection.append(
    el(
      "h3",
      "text-base font-bold tracking-tight text-slate-900 sm:text-lg",
      "3. 防災情報・各地区の公式情報",
    ),
  );
  const disasterGuide = el(
    "div",
    "flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950 sm:flex-row sm:items-center sm:justify-between",
  );
  disasterGuide.append(
    el(
      "p",
      undefined,
      "※同じ地区内でも番地ごとに浸水・土砂リスクが異なります。地区ごとのPDFとあわせて、番地単位で確認できる松本デジタルまっぷをご利用ください。",
    ),
    externalLink(
      dataset.officialLinks.digitalMap,
      "松本デジタルまっぷ (GIS) で住所を確認 ↗",
      "inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-alps-900 ring-1 ring-amber-300 transition hover:bg-alps-50",
    ),
  );
  linksSection.append(disasterGuide);

  const linksGrid = el("div", "grid gap-4 sm:grid-cols-2");
  linksGrid.append(
    renderOfficialLinksCard("候補 A", view.districtA),
    renderOfficialLinksCard("候補 B", view.districtB),
  );
  linksSection.append(linksGrid);
  fragment.append(linksSection);

  // 6. Auxiliary collapsible population / households / age / area section
  const popDetails = el(
    "details",
    "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5",
  );
  popDetails.dataset.populationDetails = "";
  popDetails.open = wasPopulationOpen;

  const popSummary = el("summary", "cursor-pointer space-y-1");
  popSummary.append(
    el(
      "span",
      "block text-sm font-bold text-slate-900 sm:text-base",
      "参考：2地区の人口・世帯数・年齢構成・参考面積を見る",
    ),
    el(
      "span",
      "block text-xs text-slate-600",
      `${view.districtA.displayName} ${formatIntJa(view.districtA.population.total)}人（${formatIntJa(view.districtA.population.households)}世帯） ／ ${view.districtB.displayName} ${formatIntJa(view.districtB.population.total)}人（${formatIntJa(view.districtB.population.households)}世帯）・${dataset.periods.populationAsOf}現在`,
    ),
  );
  popDetails.append(popSummary);

  const popBody = el("div", "mt-4 space-y-4 border-t border-slate-100 pt-4");
  const popList = renderMetricRowsList(
    view.populationRows,
    view.districtA,
    view.districtB,
    dataset,
  );
  const ageBarsGrid = el("div", "grid gap-4 sm:grid-cols-2");
  ageBarsGrid.append(
    renderAgeBarCard("候補 A", view.districtA),
    renderAgeBarCard("候補 B", view.districtB),
  );
  popBody.append(popList, ageBarsGrid);
  popDetails.append(popBody);
  fragment.append(popDetails);

  root.replaceChildren(fragment);
}
