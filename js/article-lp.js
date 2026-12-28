import { AFFILIATE_LINKS, SITE_CONFIG } from "../config/affiliates.js";
import { initLiveTicker } from "./live-counter.js";
import {
  buildTrackedAffiliateUrl,
  captureAndLoadAttribution,
  generateEventId,
  getPrimaryClickId,
} from "./tracking.js";

const CTA_ORDER = [
  {
    key: "wakeari",
    isFirst: true,
    tag: "STEP 1・まずはここから",
    desc: "解体費も片付け費も0円で、<br />そのまま売れる金額を確認する",
    btnHtml: "そのまま買取の金額を<br />無料チェック",
  },
  {
    key: "kaitai",
    isFirst: false,
    tag: "STEP 2・あわせて比較",
    desc: "補助金が使える解体業者を<br />複数社で比べて最安を知る",
    btnHtml: "解体補助金と最安見積もりを<br />無料確認",
  },
  {
    key: "noukigu",
    isFirst: false,
    tag: "STEP 3・納屋に農機具がある場合",
    desc: '壊す前に、納屋の古い農機具を<br />現金化できるか確認する <span class="nowrap">（1万〜50万円超の例）</span>',
    btnHtml: "農機具の出張買取額を<br />無料チェック",
  },
];

let attribution = {};

function trackEvent(eventName, payload = {}) {
  const eventId = payload.eventId || generateEventId(eventName.toLowerCase().slice(0, 6));
  const primary = getPrimaryClickId(attribution);
  const enriched = {
    ...payload,
    eventId,
    channel: primary ? primary.channel : "organic_or_direct",
  };
  try {
    window.__NEWBIZ_EVENTS__ = window.__NEWBIZ_EVENTS__ || [];
    window.__NEWBIZ_EVENTS__.push({ event: eventName, at: new Date().toISOString(), ...enriched });
    if (typeof window.fbq === "function" && SITE_CONFIG.metaPixelId) {
      window.fbq("trackCustom", eventName, enriched, { eventID: eventId });
    }
    if (typeof window.gtag === "function" && SITE_CONFIG.googleAdsId) {
      window.gtag("event", eventName, enriched);
    }
  } catch {
    // 計測失敗でUIを止めない
  }
  return eventId;
}

/**
 * URLパラメータ ?area= / ?pref= を安全に（DOM生成＋textContent・XSS不可）見出しへ反映
 */
function applyAngleFromParams() {
  const params = new URLSearchParams(window.location.search);
  const rawArea = (params.get("area") || params.get("pref") || "").trim().slice(0, 16);
  const area = rawArea.replace(/[<>'"&]/g, "");
  const titleEl = document.getElementById("art-title");
  if (!area || !titleEl) return;

  titleEl.textContent = "";
  titleEl.appendChild(document.createTextNode(`${area}の実家、`));
  titleEl.appendChild(document.createElement("br"));
  const accent = document.createElement("span");
  accent.className = "art-h1-accent";
  accent.textContent = "いちばんお金が残る順番";
  titleEl.appendChild(accent);
  const spBr = document.createElement("br");
  spBr.className = "sp-br";
  titleEl.appendChild(spBr);
  titleEl.appendChild(document.createTextNode("完全ガイド"));
}

function renderArticleCtas() {
  const root = document.getElementById("article-cta-stack");
  if (!root) return;

  root.innerHTML = CTA_ORDER.map(({ key, isFirst, tag, desc, btnHtml }) => {
    const item = AFFILIATE_LINKS[key];
    if (!item) return "";
    const eventId = generateEventId(`art_${key}`);
    const trackedUrl = buildTrackedAffiliateUrl(item.url, item.clickIdParam, attribution, eventId);
    const btnInner = `<span>${btnHtml}</span><span class="btn-go-arrow" aria-hidden="true">→</span>`;

    const btn = trackedUrl
      ? `<a href="${trackedUrl}" class="btn-go ${isFirst ? "is-orange" : ""}" target="_blank" rel="noopener noreferrer sponsored" data-cta="${key}" data-event-id="${eventId}">${btnInner}</a>`
      : `<button type="button" class="btn-go ${isFirst ? "is-orange" : ""}" data-cta-preview="${key}" data-event-id="${eventId}">${btnInner}</button>`;

    return `
      <div class="res-step-card ${isFirst ? "is-first" : ""}">
        <span class="res-step-tag">${tag}</span>
        <p class="res-step-desc">${desc}</p>
        ${btn}
      </div>
    `;
  }).join("");

  root.querySelectorAll("[data-cta]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliateClick", { cta: el.dataset.cta, eventId: el.dataset.eventId, page: "article_lp" });
    });
  });

  root.querySelectorAll("[data-cta-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliatePreviewClick", { cta: el.dataset.ctaPreview, eventId: el.dataset.eventId, page: "article_lp" });
      alert("ASP提携リンクを設定すると、ここからそのまま無料査定へ進みます。");
    });
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    attribution = captureAndLoadAttribution();
    applyAngleFromParams();
    initLiveTicker();
    renderArticleCtas();
  });
}
