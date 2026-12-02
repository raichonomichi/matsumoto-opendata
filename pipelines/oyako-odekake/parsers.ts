import {
  parsePublicFacilitiesCsv,
  type RawFacilityRecord,
} from "../free-wifi/parsers";
import { parseCaoHolidaysCsv } from "../matsumoto-castle/parsers";

export {
  parseCaoHolidaysCsv,
  parsePublicFacilitiesCsv,
  type RawFacilityRecord,
};

export interface RawJidokanHtmlRow {
  name: string;
  officialUrl: string;
  address: string;
  phone: string | null;
  manager: string;
}

export interface RawTsudoiHtmlRow {
  name: string;
  officialUrl: string;
  address: string;
  phone: string | null;
  manager: string;
}

export interface RawKodomoPlazaHtmlEntry {
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  scheduleText: string;
  parkingText: string;
}

const MATSUMOTO_BASE_URL = "https://www.city.matsumoto.nagano.jp";

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\u200b/g, "");
}

function stripTagsAndNormalize(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(
      /<span[^>]*class=["']external_link_text["'][^>]*>[\s\S]*?<\/span>/gi,
      "",
    )
    .replace(/<[^>]+>/g, "")
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePhoneText(raw: string): string | null {
  const clean = stripTagsAndNormalize(raw)
    .normalize("NFKC")
    .replace(/[（(]Fax[^)）]*[)）]/gi, "")
    .replace(/[^\d-]/g, "");
  return clean.length > 0 ? clean : null;
}

function resolveOfficialUrl(
  href: string | undefined,
  fallbackUrl: string,
): string {
  if (!href) return fallbackUrl;
  const trimmed = decodeHtmlEntities(href).trim();
  if (!trimmed) return fallbackUrl;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${MATSUMOTO_BASE_URL}${trimmed}`;
  return fallbackUrl;
}

/**
 * 松本市公式HTMLの「更新日：YYYY年M月D日更新」から YYYY-MM-DD を抽出する。
 */
export function parseUpdatedDateFromMatsumotoHtml(html: string): string | null {
  const m = /更新日[：:]\s*(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(html);
  if (!m) return null;
  const year = m[1];
  const month = m[2].padStart(2, "0");
  const day = m[3].padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseFacilityTableRows(
  html: string,
  fallbackUrl: string,
): RawJidokanHtmlRow[] {
  const tableMatch = /<table[^>]*>([\s\S]*?)<\/table>/i.exec(html);
  if (!tableMatch) {
    throw new Error(
      `Expected <table> in Matsumoto official page (${fallbackUrl})`,
    );
  }

  const tbodyMatch = /<tbody[^>]*>([\s\S]*?)<\/tbody>/i.exec(tableMatch[1]);
  const bodyHtml = tbodyMatch ? tbodyMatch[1] : tableMatch[1];
  const trMatches = [...bodyHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

  const rows: RawJidokanHtmlRow[] = [];
  for (const tr of trMatches) {
    const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(
      (m) => m[1],
    );
    if (tds.length < 4) continue;

    const nameCell = tds[0];
    const name = stripTagsAndNormalize(nameCell);
    if (!name) continue;

    const hrefMatch = /<a[^>]*href=["']([^"']+)["'][^>]*>/i.exec(nameCell);
    const officialUrl = resolveOfficialUrl(hrefMatch?.[1], fallbackUrl);
    const address = stripTagsAndNormalize(tds[1]).normalize("NFKC");
    const phone = normalizePhoneText(tds[2]);
    const manager = stripTagsAndNormalize(tds[3]);

    rows.push({
      name,
      officialUrl,
      address,
      phone,
      manager,
    });
  }

  return rows;
}

/**
 * 松本市公式「児童館・児童センター（2449.html）」の一覧テーブルをパースする。
 */
export function parseJidokanTableHtml(
  html: string,
  pageUrl = `${MATSUMOTO_BASE_URL}/site/kosodate/2449.html`,
): RawJidokanHtmlRow[] {
  return parseFacilityTableRows(html, pageUrl);
}

/**
 * 松本市公式「つどいの広場（2588.html）」の実施場所テーブルをパースする。
 */
export function parseTsudoiTableHtml(
  html: string,
  pageUrl = `${MATSUMOTO_BASE_URL}/site/kosodate/2588.html`,
): RawTsudoiHtmlRow[] {
  return parseFacilityTableRows(html, pageUrl);
}

function extractCoordinatesFromGoogleMapsUrl(
  url: string,
): { lat: number; lng: number } | null {
  const pinMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url);
  if (pinMatch) {
    const lat = Number.parseFloat(pinMatch[1]);
    const lng = Number.parseFloat(pinMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  const atMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url);
  if (atMatch) {
    const lat = Number.parseFloat(atMatch[1]);
    const lng = Number.parseFloat(atMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  return null;
}

/**
 * 松本市公式「こどもプラザの案内（108300.html）」の各施設ブロックをパースする。
 */
export function parseKodomoPlazaHtml(html: string): RawKodomoPlazaHtmlEntry[] {
  const sectionStart = html.indexOf("各こどもプラザの紹介");
  if (sectionStart === -1) {
    throw new Error(
      "Could not find '各こどもプラザの紹介' section in 108300.html",
    );
  }
  const footerStart = html.indexOf('<div id="section_footer"', sectionStart);
  const sectionHtml = html.slice(
    sectionStart,
    footerStart !== -1 ? footerStart : undefined,
  );

  const headingRegex = /<h4[^>]*>([\s\S]*?)<\/h4>/gi;
  const headings = [...sectionHtml.matchAll(headingRegex)];
  const entries: RawKodomoPlazaHtmlEntry[] = [];

  for (let i = 0; i < headings.length; i++) {
    const match = headings[i];
    const name = stripTagsAndNormalize(match[1]);
    if (!name.includes("こどもプラザ")) continue;

    const blockStart = (match.index ?? 0) + match[0].length;
    const blockEnd =
      i + 1 < headings.length ? headings[i + 1].index : sectionHtml.length;
    const block = sectionHtml.slice(blockStart, blockEnd);

    const addressMatch =
      /<h5[^>]*>\s*住所\s*<\/h5>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const mapLinkMatch =
      /href=["'](https?:\/\/www\.google\.co\.jp\/maps\/[^"']+)["']/i.exec(
        block,
      );
    const phoneMatch =
      /<h5[^>]*>\s*電話\s*<\/h5>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const scheduleMatch =
      /<h5[^>]*>\s*開館日時\s*<\/h5>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const parkingMatch =
      /<h5[^>]*>\s*駐車場\s*<\/h5>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);

    const address = addressMatch
      ? stripTagsAndNormalize(addressMatch[1]).normalize("NFKC")
      : "";
    const coords = mapLinkMatch
      ? extractCoordinatesFromGoogleMapsUrl(mapLinkMatch[1])
      : null;

    if (!address || !coords || !scheduleMatch || !parkingMatch) {
      throw new Error(`Incomplete kodomo plaza block for "${name}"`);
    }

    entries.push({
      name,
      address,
      lat: coords.lat,
      lng: coords.lng,
      phone: phoneMatch ? normalizePhoneText(phoneMatch[1]) : null,
      scheduleText: stripTagsAndNormalize(scheduleMatch[1]).normalize("NFKC"),
      parkingText: stripTagsAndNormalize(parkingMatch[1]).normalize("NFKC"),
    });
  }

  return entries;
}
