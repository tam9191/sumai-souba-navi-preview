/**
 * 広告クリックID引き回し・CAPI/ポストバック重複排除用トラッキングモジュール
 *
 * 役割:
 * 1. Meta(fbclid) / Google(gclid, wbraid, gbraid) / Yahoo!(yclid) / LINE(ldtag_cl) のクリックIDとUTMを保持
 * 2. ASP遷移URLにクリックIDと診断属性を安全に引き渡し、ASPの成果通知API/ポストバック→CAPI学習を可能にする
 * 3. ピクセル(ブラウザ)とCAPI(サーバー)の重複排除用 eventId を一貫生成する
 */

const STORAGE_KEY = "sumai_souba_attribution_v1";

export const TRACKED_PARAMS = [
  "fbclid",
  "gclid",
  "wbraid",
  "gbraid",
  "yclid",
  "ldtag_cl",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "angle",
  "area",
  "pref",
];

/**
 * URLクエリ文字列から計測パラメータを抽出する（純粋関数）
 * @param {string} search
 * @returns {Record<string, string>}
 */
export function extractAttributionFromSearch(search = "") {
  const params = new URLSearchParams(search || "");
  const extracted = {};
  for (const key of TRACKED_PARAMS) {
    const raw = (params.get(key) || "").trim();
    if (raw) {
      extracted[key] = raw.slice(0, 120);
    }
  }
  return extracted;
}

/**
 * 最も優先度の高い広告クリックIDと媒体種別を返す（純粋関数）
 * @param {Record<string, string>} attribution
 * @returns {{ channel: string, clickId: string } | null}
 */
export function getPrimaryClickId(attribution = {}) {
  if (attribution.fbclid) return { channel: "meta", clickId: attribution.fbclid };
  if (attribution.gclid) return { channel: "google", clickId: attribution.gclid };
  if (attribution.wbraid) return { channel: "google", clickId: attribution.wbraid };
  if (attribution.gbraid) return { channel: "google", clickId: attribution.gbraid };
  if (attribution.yclid) return { channel: "yahoo", clickId: attribution.yclid };
  if (attribution.ldtag_cl) return { channel: "line", clickId: attribution.ldtag_cl };
  return null;
}

/**
 * 重複排除用の一意な eventId を生成する
 * @param {string} prefix
 * @returns {string}
 */
export function generateEventId(prefix = "nb") {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${ts}_${rand}`;
}

/**
 * ASPリンクへクリックID引き回しパラメータを安全に付与する（純粋関数）
 * @param {string} baseUrl
 * @param {string} clickIdParam ASP側で指定されたフリーパラメータ名
 * @param {Record<string, string>} attribution
 * @param {string} eventId
 * @returns {string}
 */
export function buildTrackedAffiliateUrl(baseUrl, clickIdParam, attribution = {}, eventId = "") {
  if (!baseUrl || !baseUrl.startsWith("http")) return "";
  if (!clickIdParam) return baseUrl;

  try {
    const url = new URL(baseUrl);
    const primary = getPrimaryClickId(attribution);
    const token = primary ? `${primary.channel}:${primary.clickId}` : eventId ? `ev:${eventId}` : "";
    if (token) {
      url.searchParams.set(clickIdParam, token.slice(0, 150));
    }
    return url.toString();
  } catch {
    return baseUrl;
  }
}

/**
 * ブラウザ環境で流入パラメータを保存・マージして返す
 * @returns {Record<string, string>}
 */
export function captureAndLoadAttribution() {
  if (typeof window === "undefined") return {};

  let stored = {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = {};
  }

  const incoming = extractAttributionFromSearch(window.location.search);
  const merged = { ...stored, ...incoming };

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // プライベートブラウズ等で保存不可でも動作を継続
  }

  return merged;
}
