import {
  type CarFreeDiagnosisOutput,
  type CriterionStatus,
  type DistrictDiagnosisResult,
  formatLastBusLabel,
  formatMinutesToHHMM,
  type MatchRank,
} from "./car-free-check-engine";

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

export function rankStyles(rank: MatchRank): {
  badgeClass: string;
  barClass: string;
  borderClass: string;
} {
  if (rank === "high") {
    return {
      badgeClass: "bg-emerald-100 text-emerald-900 ring-emerald-300",
      barClass: "bg-emerald-600",
      borderClass: "border-emerald-300 bg-emerald-50/20",
    };
  }
  if (rank === "good") {
    return {
      badgeClass: "bg-alps-100 text-alps-900 ring-alps-300",
      barClass: "bg-alps-600",
      borderClass: "border-alps-300 bg-alps-50/20",
    };
  }
  if (rank === "caution") {
    return {
      badgeClass: "bg-amber-100 text-amber-900 ring-amber-300",
      barClass: "bg-amber-500",
      borderClass: "border-amber-200 bg-white",
    };
  }
  return {
    badgeClass: "bg-slate-100 text-slate-700 ring-slate-300",
    barClass: "bg-slate-400",
    borderClass: "border-slate-200 bg-white",
  };
}

function statusBadgeInfo(status: CriterionStatus): {
  symbol: string;
  className: string;
} {
  if (status === "ok") {
    return {
      symbol: "○",
      className: "bg-emerald-100 text-emerald-900 ring-emerald-200",
    };
  }
  if (status === "partial") {
    return {
      symbol: "△",
      className: "bg-amber-100 text-amber-900 ring-amber-200",
    };
  }
  if (status === "rail") {
    return {
      symbol: "駅",
      className: "bg-sky-100 text-sky-900 ring-sky-200",
    };
  }
  return {
    symbol: "×",
    className: "bg-rose-100 text-rose-900 ring-rose-200",
  };
}

function renderStopRow(
  stopItem: DistrictDiagnosisResult["topStops"][number],
): HTMLElement {
  const { stop, stopMatchPercent } = stopItem;
  const row = el(
    "div",
    "rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs",
  );

  const head = el("div", "flex flex-wrap items-center justify-between gap-2");
  head.append(
    el(
      "p",
      "font-semibold text-slate-900",
      `${stop.name}（${stop.routeCount}系統・適合${stopMatchPercent}%）`,
    ),
    el(
      "span",
      "rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200",
      stop.hasStationDirect ? "駅直通" : "地域路線",
    ),
  );
  row.append(head);

  const metrics = el(
    "div",
    "mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600",
  );

  const returnLabel =
    stop.weekdayLastReturnArrivalMin !== null &&
    stop.weekdayLastReturnStationDepMin !== null
      ? `駅発${formatMinutesToHHMM(stop.weekdayLastReturnStationDepMin)}→着${formatMinutesToHHMM(stop.weekdayLastReturnArrivalMin)}`
      : `最終発${formatMinutesToHHMM(stop.weekdayLastDepartureMin)}`;

  metrics.append(
    el(
      "span",
      undefined,
      `平日${stop.weekdayOneWayTrips}便(朝${stop.weekdayMorningOneWayTrips}/昼${stop.weekdayDaytimeOneWayTrips})`,
    ),
    el("span", undefined, `終バス:${returnLabel}`),
    el(
      "span",
      undefined,
      `土${stop.saturdayOneWayTrips}/日${stop.sundayOneWayTrips}便`,
    ),
  );
  row.append(metrics);

  return row;
}

function renderTopDistrictCard(
  item: DistrictDiagnosisResult,
  rankOrder: number,
): HTMLElement {
  const { district } = item;
  const styles = rankStyles(item.rank);
  const card = el(
    "article",
    `rounded-2xl border p-4 sm:p-5 ${styles.borderClass}`,
  );

  const topRow = el("div", "flex flex-wrap items-start justify-between gap-3");
  const titleWrap = el("div", "min-w-0 flex-1");

  const badges = el("div", "flex flex-wrap items-center gap-1.5");
  badges.append(
    el(
      "span",
      "inline-flex items-center rounded-full bg-alps-900 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white",
      `#${rankOrder}`,
    ),
    el(
      "span",
      `inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${styles.badgeClass}`,
      item.rankLabel,
    ),
    el(
      "span",
      "inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200",
      district.areaTypeLabel,
    ),
  );
  if (item.railAssisted) {
    badges.append(
      el(
        "span",
        "inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900 ring-1 ring-sky-200",
        "鉄道併用",
      ),
    );
  }

  titleWrap.append(
    badges,
    el(
      "h3",
      "mt-1.5 text-base font-bold tracking-tight text-slate-900 sm:text-lg",
      `${district.displayName}（${district.landmark}）`,
    ),
  );

  const scoreBox = el(
    "div",
    "shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-right",
  );
  scoreBox.append(
    el("p", "text-[10px] font-medium text-slate-500", "マッチ率"),
    el(
      "p",
      "text-xl font-extrabold tabular-nums text-slate-900 sm:text-2xl",
      `${item.matchPercent}%`,
    ),
  );

  topRow.append(titleWrap, scoreBox);
  card.append(topRow);

  // Progress bar
  const barTrack = el(
    "div",
    "mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80",
  );
  const barFill = el("div", `h-full rounded-full ${styles.barClass}`);
  barFill.style.width = `${item.matchPercent}%`;
  barTrack.append(barFill);
  card.append(barTrack);

  // Criteria pills (compact inline tags)
  const criteriaList = el("ul", "mt-3 flex flex-wrap gap-1.5");
  for (const c of item.criteria) {
    const li = el(
      "li",
      "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]",
    );
    const info = statusBadgeInfo(c.status);
    li.append(
      el(
        "span",
        `inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-1 ${info.className}`,
        info.symbol,
      ),
      el("span", "font-bold text-slate-900", `${c.label}:`),
      el("span", "text-slate-600", c.detail),
    );
    criteriaList.append(li);
  }
  card.append(criteriaList);

  // District stop coverage + collapsible top stops
  if (district.stopCount > 0) {
    const stopsDetails = el(
      "details",
      "mt-3 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs",
    );
    stopsDetails.append(
      el(
        "summary",
        "cursor-pointer font-semibold text-slate-700 hover:text-alps-900",
        `停留所詳細（適合 ${item.matchedStopCount}/${district.stopCount}箇所・カバー${item.coveragePercent}%）`,
      ),
    );
    const stopsWrap = el("div", "mt-2 space-y-1.5");
    for (const stItem of item.topStops) {
      stopsWrap.append(renderStopRow(stItem));
    }
    stopsDetails.append(stopsWrap);
    card.append(stopsDetails);
  }

  // Warnings (inline chips)
  if (item.warnings.length > 0) {
    const warnBox = el("div", "mt-2.5 flex flex-wrap gap-1.5");
    for (const w of item.warnings) {
      warnBox.append(
        el(
          "span",
          "inline-flex items-center rounded-md border border-amber-200 bg-amber-50/90 px-2 py-0.5 text-[11px] font-medium text-amber-900",
          `⚠ ${w}`,
        ),
      );
    }
    card.append(warnBox);
  }

  // Links
  const links = el(
    "div",
    "mt-3 flex flex-wrap gap-2 border-t border-slate-200/80 pt-2.5 text-[11px]",
  );
  const lastBusLink = el(
    "a",
    "inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-alps-800 hover:border-alps-400",
    "最終バス時刻 →",
  );
  lastBusLink.href = "/last-bus/";
  const chikuLink = externalLink(
    district.officialLinks.chikuInfoUrl,
    "地域の掲示板 ↗",
    "inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:border-alps-400",
  );
  const hazardLink = externalLink(
    district.officialLinks.hazardMapPageUrl,
    "ハザードマップ ↗",
    "inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:border-alps-400",
  );
  links.append(lastBusLink, chikuLink, hazardLink);
  card.append(links);

  return card;
}

export interface RenderDiagnosisResultOptions {
  readonly isSample?: boolean;
}

/**
 * 診断結果を結果ルート要素へ安全に描画する（textContentベース）。
 */
export function renderDiagnosisResult(
  root: HTMLElement,
  output: CarFreeDiagnosisOutput,
  options?: RenderDiagnosisResultOptions,
): void {
  const wasAllOpen =
    root.querySelector<HTMLDetailsElement>("[data-all-districts-details]")
      ?.open ?? false;

  const fragment = document.createDocumentFragment();

  // Summary banner
  const banner = el(
    "div",
    "rounded-2xl border-2 border-alps-300 bg-alps-50/80 px-4 py-3.5 sm:px-5 sm:py-4",
  );
  banner.append(
    el(
      "p",
      "text-xs font-bold uppercase tracking-wider text-alps-800",
      options?.isSample ? "診断結果（サンプル）" : "診断結果",
    ),
    el(
      "h3",
      "mt-0.5 text-lg font-bold tracking-tight text-alps-950 sm:text-xl",
      output.headline,
    ),
  );
  fragment.append(banner);

  // Top 5 matches
  const topWrap = el("div", "space-y-3");
  topWrap.append(
    el(
      "h3",
      "text-base font-bold tracking-tight text-slate-900 sm:text-lg",
      "上位5地区",
    ),
  );
  output.topMatches.forEach((item, idx) => {
    topWrap.append(renderTopDistrictCard(item, idx + 1));
  });
  fragment.append(topWrap);

  // All 35 districts collapsible table
  const details = el(
    "details",
    "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5",
  );
  details.setAttribute("data-all-districts-details", "");
  details.open = wasAllOpen;
  details.append(
    el(
      "summary",
      "cursor-pointer text-sm font-bold text-alps-900",
      `全${output.allResults.length}地区の一覧を見る`,
    ),
  );

  const list = el(
    "div",
    "mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-2",
  );
  output.allResults.forEach((item, idx) => {
    const row = el(
      "div",
      "flex flex-wrap items-center justify-between gap-2 py-2 text-xs",
    );
    const styles = rankStyles(item.rank);
    const left = el("div", "min-w-0 flex-1");
    const bestStop = item.topStops[0]?.stop;
    left.append(
      el(
        "p",
        "font-bold text-slate-900",
        `${idx + 1}. ${item.district.displayName}（${item.district.landmark}）`,
      ),
      el(
        "p",
        "text-[11px] text-slate-600",
        bestStop
          ? `${bestStop.name}（平日${bestStop.weekdayOneWayTrips}便/日${bestStop.sundayOneWayTrips}便・${formatLastBusLabel(bestStop)}）`
          : item.district.stations.length > 0
            ? `駅: ${item.district.stations.map((s) => `${s.name}駅`).join("・")}`
            : "バス停・鉄道駅なし",
      ),
    );
    const right = el("div", "flex shrink-0 items-center gap-2");
    right.append(
      el(
        "span",
        `rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${styles.badgeClass}`,
        item.rankLabel,
      ),
      el(
        "span",
        "w-11 text-right font-mono text-sm font-bold text-slate-900",
        `${item.matchPercent}%`,
      ),
    );
    row.append(left, right);
    list.append(row);
  });
  details.append(list);
  fragment.append(details);

  root.replaceChildren(fragment);
}
