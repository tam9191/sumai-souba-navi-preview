import { AFFILIATE_LINKS, SITE_CONFIG } from "../config/affiliates.js";
import { calculateDiagnosis } from "./calculator.js";
import { computeLiveUserCount, initLiveTicker } from "./live-counter.js";
import {
  buildTrackedAffiliateUrl,
  captureAndLoadAttribution,
  generateEventId,
  getPrimaryClickId,
} from "./tracking.js";

export { computeLiveUserCount };

const Q1_OPTIONS = [
  {
    id: "old_akiya",
    label: "普通の古い空き家",
    titleHtml: "普通の古い空き家",
    sub: "30坪前後の実家",
    img: "./images/illus-old-house.jpg",
    size: "medium",
    road: "normal",
    items: ["empty"],
  },
  {
    id: "zanchibutsu",
    label: "家具・荷物がそのまま",
    titleHtml: "家具・荷物が<br />そのまま",
    sub: "片付け前の実家",
    img: "./images/illus-furniture.jpg",
    size: "medium",
    road: "normal",
    items: ["furniture"],
  },
  {
    id: "noukigu",
    label: "納屋に古い農機具あり",
    titleHtml: "納屋に古い<br />農機具あり",
    sub: "トラクターなど",
    img: "./images/illus-tractor.jpg",
    size: "large",
    road: "normal",
    items: ["furniture", "noukigu"],
  },
  {
    id: "large_narrow",
    label: "大きめ・道が狭い家",
    titleHtml: "大きめ・道が<br />狭い家",
    sub: "40坪超や狭い道",
    img: "./images/illus-narrow-house.jpg",
    size: "large",
    road: "narrow",
    items: ["furniture"],
  },
];

// 地方→地域単価補正用の代表都道府県を紐付け（390pxスマホでも全8枚1行・割れゼロ）
const Q2_REGIONS = [
  { id: "hokkaido_tohoku", label: "北海道・東北", sub: "北海道・宮城など", repPref: "秋田県" },
  { id: "kanto", label: "関東", sub: "東京・神奈川など", repPref: "埼玉県" },
  { id: "hokuriku_koshin", label: "北陸・甲信越", sub: "新潟・長野など", repPref: "新潟県" },
  { id: "tokai", label: "東海", sub: "愛知・静岡など", repPref: "愛知県" },
  { id: "kansai", label: "関西", sub: "大阪・兵庫など", repPref: "大阪府" },
  { id: "chugoku", label: "中国", sub: "広島・岡山など", repPref: "広島県" },
  { id: "shikoku", label: "四国", sub: "香川・愛媛など", repPref: "香川県" },
  { id: "kyushu_okinawa", label: "九州・沖縄", sub: "福岡・熊本など", repPref: "福岡県" },
];

const Q3_AGES = [
  {
    id: "old_quake",
    label: "昭和56年以前",
    sub: "1981年以前・補助金の対象候補",
    img: "./images/illus-age-old.jpg",
    ageCode: "old_quake",
  },
  {
    id: "mid_age",
    label: "昭和57年以降",
    sub: "1982年以降・築44年以下",
    img: "./images/illus-age-mid.jpg",
    ageCode: "mid_age",
  },
  {
    id: "unknown",
    label: "はっきりわからない",
    sub: "だいたいの目安で試算",
    img: "./images/illus-age-unknown.jpg",
    ageCode: "old_quake",
  },
];

// ウチだけの「いちばんお金が残る順番」用ラベル（意味の切れ目で自然に改行・余計な※ゼロ）
const ACTION_COPY = {
  wakeari: {
    desc: "解体費も片付け費も0円で、<br />そのまま売れる金額を確認する",
    descEmpty: "解体費をかけず、そのまま<br />売れる金額を先に確認する",
    btnHtml: "そのまま買取の金額を<br />無料チェック",
    btnText: "そのまま買取の金額を無料チェック",
  },
  kaitai: {
    desc: "補助金が使える解体業者を<br />複数社で比べて最安を知る",
    descNoSub: "複数の解体業者で見積もりを<br />比べて最安を知る",
    btnHtml: "解体補助金と最安見積もりを<br />無料確認",
    btnHtmlNoSub: "解体費用の最安見積もりを<br />無料確認",
    btnText: "解体補助金と最安見積もりを無料確認",
  },
  noukigu: {
    desc: '壊す前に、納屋の古い農機具を<br />現金化できるか確認する <span class="nowrap">（1万〜50万円超の例）</span>',
    btnHtml: "農機具の出張買取額を<br />無料チェック",
    btnText: "農機具の出張買取額を無料チェック",
  },
};

// 人間がLINEで1通ずつ打って送る自然な間合い（早すぎて機械っぽくならない1.15〜1.5秒）
export const CHAT_TIMING = {
  initialLeadMs: 900,
  typingShortMs: 1150,
  typingNormalMs: 1320,
  typingLongMs: 1500,
  betweenBubblesMs: 420,
};

const REDUCED_MOTION =
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  isBusy: false,
  hasStarted: false,
  hasInteracted: false,
  runToken: 0,
  attribution: {},
  answers: {
    q1: null,
    region: null,
    q3: null,
  },
};

function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, REDUCED_MOTION ? 0 : ms));
}

function trackEvent(eventName, payload = {}) {
  const eventId = payload.eventId || generateEventId(eventName.toLowerCase().slice(0, 6));
  const primary = getPrimaryClickId(state.attribution);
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
    // ignore
  }
  return eventId;
}

/**
 * URLパラメータ ?area= / ?pref= を安全に（XSS不可・DOM生成＋textContent）見出しへ反映
 */
function applyAngleFromParams() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("area") || params.get("pref") || "").trim().slice(0, 16);
  const area = raw.replace(/[<>'"&]/g, "");
  const titleEl = document.getElementById("ch-title");
  if (!area || !titleEl) return;

  titleEl.textContent = "";
  titleEl.appendChild(document.createTextNode(`${area}の実家、`));
  titleEl.appendChild(document.createElement("br"));
  const accent = document.createElement("span");
  accent.className = "ch-h1-accent";
  accent.textContent = "いちばんお金が残る順番";
  titleEl.appendChild(accent);
  titleEl.appendChild(document.createTextNode("が"));
  const spBr = document.createElement("br");
  spBr.className = "sp-br";
  titleEl.appendChild(spBr);
  titleEl.appendChild(document.createTextNode("30秒でわかる"));
}

function scrollChatFocus(mode = "controls") {
  const controls = document.getElementById("chat-controls");
  if (!controls || typeof controls.scrollIntoView !== "function") return;
  if (mode === "result") {
    controls.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (!state.hasInteracted) return;
  controls.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function updateStepPill(text) {
  const pill = document.getElementById("ch-step-pill");
  if (pill) pill.textContent = text;
}

function appendUserMessage(text) {
  const log = document.getElementById("chat-log");
  if (!log) return;
  const row = document.createElement("div");
  row.className = "msg is-user";
  row.innerHTML = `
    <div class="bubble-col">
      <div class="bubble"></div>
      <span class="msg-time">既読 ${nowTimeStr()}</span>
    </div>
  `;
  row.querySelector(".bubble").textContent = text;
  log.appendChild(row);
  scrollChatFocus("controls");
}

function appendBotMessage(text, showAvatar = true) {
  const log = document.getElementById("chat-log");
  if (!log) return;
  const row = document.createElement("div");
  row.className = "msg is-bot";
  const avatarHtml = showAvatar
    ? `<img class="msg-avatar" src="./images/chat-concierge.jpg" alt="" />`
    : `<span class="msg-avatar-spacer" aria-hidden="true"></span>`;
  row.innerHTML = `
    ${avatarHtml}
    <div class="bubble-col">
      <div class="bubble"></div>
      <span class="msg-time">${nowTimeStr()}</span>
    </div>
  `;
  row.querySelector(".bubble").textContent = text;
  log.appendChild(row);
  scrollChatFocus("controls");
}

function showTypingIndicator(label = "") {
  const log = document.getElementById("chat-log");
  if (!log) return null;
  const row = document.createElement("div");
  row.className = "msg is-bot is-typing";
  row.innerHTML = `
    <img class="msg-avatar" src="./images/chat-concierge.jpg" alt="" />
    <div class="typing-bubble" aria-label="入力中">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      ${label ? `<span class="typing-label">${label}</span>` : ""}
    </div>
  `;
  log.appendChild(row);
  scrollChatFocus("controls");
  return row;
}

async function playBotSequence(items, token) {
  for (let i = 0; i < items.length; i += 1) {
    if (token !== state.runToken) return false;
    const item =
      typeof items[i] === "string"
        ? { text: items[i], delay: CHAT_TIMING.typingNormalMs, label: "" }
        : items[i];
    const typingEl = showTypingIndicator(item.label || "");
    await wait(item.delay ?? CHAT_TIMING.typingNormalMs);
    if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
    if (token !== state.runToken) return false;
    appendBotMessage(item.text, i === 0);
    if (i < items.length - 1) await wait(CHAT_TIMING.betweenBubblesMs);
  }
  return token === state.runToken;
}

/**
 * 選んだ3問から、本物の計算エンジン（calculator.js）で条件別の金額と最適順を返す
 * 画面の見出し・比較バー・補助金内訳で数字が1円もズレないよう、表示用数値を一元算出する
 */
export function computeChatDiagnosis(q1Id, regionId, q3Id) {
  const q1 = Q1_OPTIONS.find((o) => o.id === q1Id) || Q1_OPTIONS[0];
  const reg = Q2_REGIONS.find((r) => r.id === regionId) || Q2_REGIONS[1];
  const q3 = Q3_AGES.find((a) => a.id === q3Id) || Q3_AGES[0];
  const isAgeUnknown = q3.id === "unknown";
  const hasZanchibutsu = q1.items.includes("furniture");

  const diag = calculateDiagnosis({
    relation: "owner",
    prefecture: reg.repPref,
    structure: "wood",
    size: q1.size,
    age: q3.ageCode,
    road: q1.road,
    items: q1.items,
    timeline: "within_6m",
  });

  // 農機具ありの場合は「農機具を先に売る」をSTEP 1、そのまま買取をSTEP 2、解体補助金比較をSTEP 3にする
  let order = [...diag.recommendedCtas];
  if (q1.id === "noukigu") {
    order = ["noukigu", "wakeari", "kaitai"];
  }

  // 見出しの最大差額＝補助金前の解体（＋片付け）総額の最大値（バー1の最大値と100%一致させる）
  const c = diag.costs;
  const display = {
    maxDiffMan: c.totalOutlayMax,
    grossMinMan: c.totalOutlayMin,
    grossMaxMan: c.totalOutlayMax,
    hasZanchibutsu,
    isAgeUnknown,
    subsidyApplicable: c.subsidyApplicable,
    subsidyMinMan: c.effectiveSubsidyMin,
    subsidyMaxMan: c.effectiveSubsidyMax,
    netMinMan: c.netOutlayMin,
    netMaxMan: c.netOutlayMax,
  };

  return { q1, reg, q3, diag, order, display };
}

function renderQ1Controls() {
  const ctrl = document.getElementById("chat-controls");
  if (!ctrl) return;
  updateStepPill("1 / 3問");
  ctrl.innerHTML = `
    <div class="ch-controls-inner">
      <p class="ctrl-hint">お家の状態に近いものをタップしてください</p>
      <div class="opt-grid-2">
        ${Q1_OPTIONS.map(
          (o) => `
            <button type="button" class="opt-card" data-q1="${o.id}">
              <img class="opt-art" src="${o.img}" alt="" width="96" height="96" />
              <span class="opt-title">${o.titleHtml}</span>
              <span class="opt-sub">${o.sub}</span>
            </button>
          `
        ).join("")}
      </div>
    </div>
  `;

  ctrl.querySelectorAll("[data-q1]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (state.isBusy) return;
      state.hasInteracted = true;
      state.isBusy = true;
      const token = state.runToken;
      const opt = Q1_OPTIONS.find((o) => o.id === btn.dataset.q1);
      state.answers.q1 = opt;
      trackEvent("DiagnosisStart", { condition: opt.id, page: "chat_lp" });

      ctrl.innerHTML = "";
      appendUserMessage(opt.label);
      await wait(260);
      const ok = await playBotSequence(
        [
          { text: "ありがとうございます。", delay: CHAT_TIMING.typingShortMs },
          { text: "地域によって解体費と補助金が変わります。", delay: CHAT_TIMING.typingNormalMs },
          { text: "お家はどの地域ですか？", delay: CHAT_TIMING.typingShortMs },
        ],
        token
      );
      state.isBusy = false;
      if (ok) renderQ2Controls();
    });
  });
}

function renderQ2Controls() {
  const ctrl = document.getElementById("chat-controls");
  if (!ctrl) return;
  updateStepPill("2 / 3問");
  ctrl.innerHTML = `
    <div class="ch-controls-inner">
      <p class="ctrl-hint">地域をタップしてください</p>
      <div class="opt-grid-2">
        ${Q2_REGIONS.map(
          (r) => `
            <button type="button" class="region-card" data-q2="${r.id}">
              <span class="region-main">
                <strong>${r.label}</strong>
                <span>${r.sub}</span>
              </span>
            </button>
          `
        ).join("")}
      </div>
    </div>
  `;
  scrollChatFocus("controls");

  ctrl.querySelectorAll("[data-q2]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (state.isBusy) return;
      state.isBusy = true;
      const token = state.runToken;
      const reg = Q2_REGIONS.find((r) => r.id === btn.dataset.q2);
      state.answers.region = reg;

      ctrl.innerHTML = "";
      appendUserMessage(reg.label);
      await wait(260);
      const ok = await playBotSequence(
        [
          { text: `${reg.label}ですね、承知しました。`, delay: CHAT_TIMING.typingShortMs },
          { text: "最後に1つだけ伺います。", delay: CHAT_TIMING.typingShortMs },
          { text: "昭和56年以前に建ったお家ですか？", delay: CHAT_TIMING.typingNormalMs },
        ],
        token
      );
      state.isBusy = false;
      if (ok) renderQ3Controls();
    });
  });
}

function renderQ3Controls() {
  const ctrl = document.getElementById("chat-controls");
  if (!ctrl) return;
  updateStepPill("3 / 3問");
  ctrl.innerHTML = `
    <div class="ch-controls-inner">
      <p class="ctrl-hint">最後です（タップですぐ結果が出ます）</p>
      <div class="opt-grid-1">
        ${Q3_AGES.map(
          (a) => `
            <button type="button" class="opt-card is-row" data-q3="${a.id}">
              <img class="opt-art" src="${a.img}" alt="" width="84" height="84" />
              <span>
                <span class="opt-title" style="display:block">${a.label}</span>
                <span class="opt-sub">${a.sub}</span>
              </span>
            </button>
          `
        ).join("")}
      </div>
    </div>
  `;
  scrollChatFocus("controls");

  ctrl.querySelectorAll("[data-q3]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (state.isBusy) return;
      state.isBusy = true;
      const token = state.runToken;
      const q3 = Q3_AGES.find((a) => a.id === btn.dataset.q3);
      state.answers.q3 = q3;

      const result = computeChatDiagnosis(state.answers.q1.id, state.answers.region.id, q3.id);
      trackEvent("DiagnosisComplete", {
        condition: state.answers.q1.id,
        region: state.answers.region.id,
        age: q3.id,
        netOutlayMax: result.diag.costs.netOutlayMax,
        page: "chat_lp",
      });

      ctrl.innerHTML = "";
      appendUserMessage(q3.label);
      await wait(260);

      const d = result.display;
      const costActionText = d.hasZanchibutsu ? "解体と片付けをする" : "そのまま解体する";

      let firstStepLine = "";
      if (result.order[0] === "noukigu") {
        firstStepLine = "まずは納屋の農機具から査定するのがいちばんお金が残ります。";
      } else if (result.order[0] === "wakeari") {
        firstStepLine = "まずは壊さず、そのまま売れる金額を先に確かめるのがお得です。";
      } else if (d.isAgeUnknown) {
        firstStepLine = "築年数と補助金の対象確認、そしてそのまま買取の両方を比べるのが安全です。";
      } else if (!d.subsidyApplicable) {
        firstStepLine = "まずは複数社の相見積もりで解体最安を押さえつつ、そのまま買取額と比べましょう。";
      } else {
        firstStepLine = "まずは補助金と相見積もりで解体最安を押さえつつ、そのまま買取額と比べましょう。";
      }

      const ok = await playBotSequence(
        [
          { text: "ありがとうございます。あなたの条件で試算しますね。", delay: CHAT_TIMING.typingShortMs },
          {
            text: `お待たせしました！${costActionText}と最大${d.maxDiffMan}万円ほどかかる条件です。`,
            delay: CHAT_TIMING.typingLongMs,
            label: "条件別に試算中...",
          },
          { text: firstStepLine, delay: CHAT_TIMING.typingNormalMs },
          { text: "下のいちばんお金が残る順番から、無料で金額を確認してみてください。", delay: CHAT_TIMING.typingNormalMs },
        ],
        token
      );
      state.isBusy = false;
      if (ok) renderResultControls(result);
    });
  });
}

function renderResultControls(result) {
  const ctrl = document.getElementById("chat-controls");
  if (!ctrl) return;
  updateStepPill("診断完了");

  const d = result.display;
  const bar1Label = d.hasZanchibutsu
    ? d.subsidyApplicable
      ? "解体・片付け費の目安（補助金前）"
      : "解体・片付け費の目安"
    : d.subsidyApplicable
    ? "解体費の目安（補助金前）"
    : "解体費の目安";

  const bar2Label = d.hasZanchibutsu ? "荷物そのまま買取の場合" : "そのまま買取の場合";

  // 補助金前（例：120〜185万円）と補助金差引後の実質（例：70〜155万円）を暗算100%一致で明記
  // Q3が「わからない」のときは断定せず条件付き表現にする
  let subsidyNote = "";
  if (d.subsidyApplicable) {
    if (d.isAgeUnknown) {
      subsidyNote = `<div class="res-subsidy-pill">
        昭和56年以前の木造なら、解体補助金 <strong class="nowrap">${d.subsidyMinMan}〜${d.subsidyMaxMan}万円</strong> の対象になる可能性があります。<br />
        補助金が使えた場合の実質負担：<strong class="nowrap net-strong">${d.netMinMan}〜${d.netMaxMan}万円</strong>
      </div>`;
    } else {
      subsidyNote = `<div class="res-subsidy-pill">
        解体補助金 <strong class="nowrap">${d.subsidyMinMan}〜${d.subsidyMaxMan}万円</strong> の対象候補です。<br />
        補助金を使えた場合の実質負担：<strong class="nowrap net-strong">${d.netMinMan}〜${d.netMaxMan}万円</strong>
      </div>`;
    }
  }

  // 全ステップ（農機具ありは3ステップ、それ以外は2ステップ）を漏れなく描画
  const stepCards = result.order
    .map((key, idx) => {
      const item = AFFILIATE_LINKS[key];
      const copy = ACTION_COPY[key];
      if (!item || !copy) return "";
      const eventId = generateEventId(`ch_${key}`);
      const trackedUrl = buildTrackedAffiliateUrl(item.url, item.clickIdParam, state.attribution, eventId);
      const isFirst = idx === 0;
      let descHtml = copy.desc;
      let btnLabelHtml = copy.btnHtml;
      if (key === "wakeari" && !d.hasZanchibutsu) {
        descHtml = copy.descEmpty;
      } else if (key === "kaitai" && !d.subsidyApplicable) {
        descHtml = copy.descNoSub;
        btnLabelHtml = copy.btnHtmlNoSub;
      }
      const stepSub = isFirst ? "・まずはここから" : idx === 1 ? "・あわせて比較" : "・解体する場合の比較";
      const btnInner = `<span>${btnLabelHtml}</span><span class="btn-go-arrow" aria-hidden="true">→</span>`;

      const btnHtml = trackedUrl
        ? `<a href="${trackedUrl}" class="btn-go ${isFirst ? "is-orange" : ""}" target="_blank" rel="noopener noreferrer sponsored" data-cta="${key}" data-event-id="${eventId}">${btnInner}</a>`
        : `<button type="button" class="btn-go ${isFirst ? "is-orange" : ""}" data-cta-preview="${key}" data-event-id="${eventId}">${btnInner}</button>`;

      return `
        <div class="res-step-card ${isFirst ? "is-first" : ""}">
          <span class="res-step-tag">STEP ${idx + 1}${stepSub}</span>
          <p class="res-step-desc">${descHtml}</p>
          ${btnHtml}
        </div>
      `;
    })
    .join("");

  ctrl.innerHTML = `
    <div class="ch-controls-inner">
      <div class="res-diff-banner">
        <p class="res-diff-label">${result.reg.label}・${result.q1.label}の試算結果</p>
        <p class="res-diff-big">進め方で<br /><span class="nowrap">最大 ${d.maxDiffMan}万円の差</span></p>
        <div class="res-bars">
          <div class="rb-row">
            <div class="rb-head">
              <span>${bar1Label}</span>
              <span class="is-red">${d.grossMinMan}〜${d.grossMaxMan}万円</span>
            </div>
            <div class="rb-track"><div class="rb-fill is-red"></div></div>
          </div>
          <div class="rb-row">
            <div class="rb-head">
              <span>${bar2Label}</span>
              <span class="is-green">持ち出し 0円</span>
            </div>
            <div class="rb-track"><div class="rb-fill is-green"></div></div>
          </div>
        </div>
        ${subsidyNote}
      </div>

      <p class="res-order-title">あなたのお家でいちばんお金が残る順番</p>
      <div class="res-cta-stack">${stepCards}</div>
      <button type="button" id="chat-reset" class="btn-reset">条件を変えてやり直す</button>
    </div>
  `;
  // 結果表示時は必ず「進め方で最大○○万円の差」の先頭へピタッと着地させる
  scrollChatFocus("result");

  ctrl.querySelectorAll("[data-cta]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliateClick", { cta: el.dataset.cta, eventId: el.dataset.eventId, page: "chat_lp" });
    });
  });

  ctrl.querySelectorAll("[data-cta-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliatePreviewClick", { cta: el.dataset.ctaPreview, eventId: el.dataset.eventId, page: "chat_lp" });
      alert("ASP提携リンクを設定すると、ここからそのまま無料査定へ進みます。");
    });
  });

  const resetBtn = ctrl.querySelector("#chat-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      startChat(0);
      const topEl = document.getElementById("chat-top");
      if (topEl) topEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

async function startChat(leadDelayMs = CHAT_TIMING.initialLeadMs) {
  state.hasStarted = true;
  state.runToken += 1;
  const token = state.runToken;
  state.isBusy = true;
  state.hasInteracted = false;
  state.answers = { q1: null, region: null, q3: null };

  const log = document.getElementById("chat-log");
  const ctrl = document.getElementById("chat-controls");
  if (log) log.innerHTML = "";
  if (ctrl) ctrl.innerHTML = "";

  updateStepPill("1 / 3問");
  if (leadDelayMs > 0) await wait(leadDelayMs);
  if (token !== state.runToken) return;

  const ok = await playBotSequence(
    [
      { text: "こんにちは！担当のさくらです。", delay: CHAT_TIMING.typingShortMs },
      { text: "解体・買取・農機具で一番お金が残る順番を調べます。", delay: CHAT_TIMING.typingNormalMs },
      { text: "まず、お家の状態に近いものを選んでください。", delay: CHAT_TIMING.typingNormalMs },
    ],
    token
  );
  state.isBusy = false;
  if (ok) renderQ1Controls();
}

/**
 * チャット枠が画面内に入ったタイミング（＋見出しを読む一呼吸）で初めて1通目から送信を開始する
 * 開いた瞬間に3通とも出終わっている静止画感を防ぎつつ、PC・スマホどちらでも確実に発火させる
 */
function initChatTrigger() {
  const chatWindow = document.querySelector(".ch-window");
  if (!chatWindow) {
    startChat(CHAT_TIMING.initialLeadMs);
    return;
  }

  let triggered = false;
  let observer = null;
  const fire = (leadDelayMs) => {
    if (triggered) return;
    triggered = true;
    if (observer) observer.disconnect();
    window.removeEventListener("scroll", checkVisible);
    startChat(leadDelayMs);
  };

  const checkVisible = () => {
    const rect = chatWindow.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    if (rect.top < vh * 0.9 && rect.bottom > 0) {
      const delay = window.scrollY > 20 ? 250 : CHAT_TIMING.initialLeadMs;
      fire(delay);
    }
  };

  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const delay = window.scrollY > 20 ? 250 : CHAT_TIMING.initialLeadMs;
            fire(delay);
          }
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(chatWindow);
  }

  window.addEventListener("scroll", checkVisible, { passive: true });
  setTimeout(checkVisible, 120);
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    state.attribution = captureAndLoadAttribution();
    applyAngleFromParams();
    initLiveTicker();
    initChatTrigger();
  });
}
