import {
  PREFECTURES,
  calculateDiagnosis,
  normalizePrefecture,
  validateDirectLeadForm,
} from "./calculator.js";
import { AFFILIATE_LINKS, SITE_CONFIG } from "../config/affiliates.js";
import {
  buildTrackedAffiliateUrl,
  captureAndLoadAttribution,
  generateEventId,
  getPrimaryClickId,
} from "./tracking.js";

// イエウールTTP：8地方グループで直感的に都道府県を1タップ選択
const REGION_GROUPS = [
  { name: "関東", prefs: ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"] },
  { name: "関西", prefs: ["大阪府", "兵庫県", "京都府", "滋賀県", "奈良県", "和歌山県"] },
  { name: "東海・甲信越", prefs: ["愛知県", "静岡県", "岐阜県", "三重県", "新潟県", "長野県", "山梨県"] },
  { name: "北海道・東北", prefs: ["北海道", "宮城県", "福島県", "青森県", "岩手県", "秋田県", "山形県"] },
  { name: "北陸・中国・四国", prefs: ["富山県", "石川県", "福井県", "広島県", "岡山県", "山口県", "島根県", "鳥取県", "香川県", "愛媛県", "徳島県", "高知県"] },
  { name: "九州・沖縄", prefs: ["福岡県", "熊本県", "鹿児島県", "長崎県", "大分県", "佐賀県", "宮崎県", "沖縄県"] },
];

// クラッソーネTTP：一目で分かるカラーSVGイラスト辞書
const ICONS = {
  owner: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="16" r="7" fill="#1b3b8c"/><path d="M11 38c0-7.2 5.8-12 13-12s13 4.8 13 12" fill="#3b6ce6"/><circle cx="36" cy="14" r="6" fill="#ea580c"/><path d="M33.5 14l1.8 1.8 3.2-3.4" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  family: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="17" cy="17" r="6" fill="#1b3b8c"/><path d="M7 37c0-6 4.5-10 10-10s10 4 10 10" fill="#3b6ce6"/><circle cx="32" cy="19" r="5" fill="#ea580c"/><path d="M24 37c0-5 3.6-8.5 8-8.5s8 3.5 8 8.5" fill="#fb923c"/></svg>`,
  other: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="22" cy="22" r="10" stroke="#64748b" stroke-width="3.2" fill="#e2e8f0"/><path d="M29.5 29.5L39 39" stroke="#475569" stroke-width="4" stroke-linecap="round"/></svg>`,
  wood: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M6 23L24 9l18 14" stroke="#c81e24" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="11" y="22" width="26" height="17" rx="2" fill="#fef3c7" stroke="#92400e" stroke-width="2.4"/><rect x="20" y="28" width="8" height="11" fill="#b45309"/><rect x="14" y="26" width="4" height="4" fill="#3b82f6"/><rect x="30" y="26" width="4" height="4" fill="#3b82f6"/></svg>`,
  steel: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="10" y="12" width="28" height="27" rx="2" fill="#dbeafe" stroke="#1b3b8c" stroke-width="2.6"/><path d="M10 21h28M10 30h28M20 12v27M28 12v27" stroke="#3b6ce6" stroke-width="2"/></svg>`,
  rc: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="11" y="8" width="26" height="32" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="2.6"/><rect x="16" y="13" width="5" height="5" fill="#64748b"/><rect x="27" y="13" width="5" height="5" fill="#64748b"/><rect x="16" y="22" width="5" height="5" fill="#64748b"/><rect x="27" y="22" width="5" height="5" fill="#64748b"/><rect x="21" y="31" width="6" height="9" fill="#1e293b"/></svg>`,
  size_s: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M10 26L24 15l14 11" stroke="#ea580c" stroke-width="3.5" stroke-linecap="round"/><rect x="14" y="25" width="20" height="13" rx="2" fill="#ffedd5" stroke="#ea580c" stroke-width="2"/></svg>`,
  size_m: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M8 22L24 10l16 12" stroke="#1b3b8c" stroke-width="3.5" stroke-linecap="round"/><rect x="12" y="21" width="24" height="17" rx="2" fill="#dbeafe" stroke="#1b3b8c" stroke-width="2.2"/><rect x="20" y="28" width="8" height="10" fill="#1b3b8c"/></svg>`,
  size_l: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M6 21L20 10l14 11" stroke="#1b3b8c" stroke-width="3.2" stroke-linecap="round"/><rect x="9" y="20" width="22" height="18" fill="#dbeafe" stroke="#1b3b8c" stroke-width="2"/><rect x="31" y="24" width="10" height="14" fill="#bfdbfe" stroke="#1b3b8c" stroke-width="2"/></svg>`,
  size_xl: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M4 21L17 10l13 11" stroke="#c81e24" stroke-width="3" stroke-linecap="round"/><rect x="7" y="20" width="20" height="18" fill="#fef3c7" stroke="#92400e" stroke-width="2"/><path d="M27 23l8-6 9 6" stroke="#15803d" stroke-width="3" stroke-linecap="round"/><rect x="29" y="23" width="13" height="15" fill="#dcfce7" stroke="#15803d" stroke-width="2"/></svg>`,
  old_quake: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="24" r="16" fill="#fef3c7" stroke="#d97706" stroke-width="2.5"/><text x="24" y="22" text-anchor="middle" font-size="11" font-weight="900" fill="#92400e">補助金</text><text x="24" y="34" text-anchor="middle" font-size="10" font-weight="800" fill="#c81e24">対象候補</text></svg>`,
  mid_age: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="24" r="16" fill="#dbeafe" stroke="#1b3b8c" stroke-width="2.5"/><path d="M24 15v9l6 4" stroke="#1b3b8c" stroke-width="3" stroke-linecap="round"/></svg>`,
  newer: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="24" r="16" fill="#dcfce7" stroke="#15803d" stroke-width="2.5"/><path d="M16 24l5 5 11-11" stroke="#15803d" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  road_ok: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><path d="M14 38L19 10h10l5 28H14z" fill="#64748b"/><path d="M24 14v5M24 24v5M24 33v4" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  road_narrow: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="6" y="14" width="11" height="24" fill="#cbd5e1" stroke="#475569" stroke-width="2"/><rect x="31" y="14" width="11" height="24" fill="#cbd5e1" stroke="#475569" stroke-width="2"/><path d="M21 38l2-22h2l2 22h-6z" fill="#ef4444"/><circle cx="24" cy="10" r="4" fill="#ea580c"/></svg>`,
  road_dense: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="6" y="18" width="12" height="20" fill="#bfdbfe" stroke="#1b3b8c" stroke-width="2"/><rect x="18" y="12" width="12" height="26" fill="#fde68a" stroke="#b45309" stroke-width="2"/><rect x="30" y="18" width="12" height="20" fill="#bfdbfe" stroke="#1b3b8c" stroke-width="2"/></svg>`,
  furniture: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="9" y="12" width="30" height="24" rx="2" fill="#fde68a" stroke="#92400e" stroke-width="2.4"/><path d="M9 24h30M24 12v24" stroke="#92400e" stroke-width="2"/><circle cx="20" cy="18" r="1.5" fill="#92400e"/><circle cx="28" cy="18" r="1.5" fill="#92400e"/></svg>`,
  noukigu: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="14" y="16" width="18" height="12" rx="2" fill="#dc2626"/><rect x="24" y="10" width="9" height="8" rx="1" fill="#991b1b"/><circle cx="17" cy="31" r="7" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5"/><circle cx="33" cy="33" r="5" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/></svg>`,
  empty: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="10" y="14" width="28" height="22" rx="3" fill="#ecfdf5" stroke="#15803d" stroke-width="2.4"/><path d="M18 25l4 4 9-9" stroke="#15803d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  time_fast: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="25" r="14" fill="#fee2e2" stroke="#c81e24" stroke-width="2.5"/><path d="M24 17v8l6 3" stroke="#c81e24" stroke-width="3" stroke-linecap="round"/><path d="M20 7h8" stroke="#c81e24" stroke-width="3" stroke-linecap="round"/></svg>`,
  time_mid: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><rect x="9" y="12" width="30" height="26" rx="3" fill="#dbeafe" stroke="#1b3b8c" stroke-width="2.4"/><path d="M9 20h30M17 8v6M31 8v6" stroke="#1b3b8c" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  time_later: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none"><circle cx="24" cy="24" r="15" fill="#f1f5f9" stroke="#475569" stroke-width="2.4"/><path d="M18 24h12M24 18v12" stroke="#475569" stroke-width="2.6" stroke-linecap="round"/></svg>`,
};

const state = {
  step: 1,
  totalSteps: 7,
  hasInteracted: false,
  attribution: {},
  answers: {
    relation: "",
    prefecture: "",
    structure: "wood",
    size: "",
    age: "",
    road: "",
    items: [],
    timeline: "",
  },
};

function trackEvent(eventName, payload = {}) {
  const eventId = payload.eventId || generateEventId(eventName.toLowerCase().slice(0, 6));
  const primaryClick = getPrimaryClickId(state.attribution);
  const enriched = {
    ...payload,
    eventId,
    channel: primaryClick ? primaryClick.channel : "organic_or_direct",
  };

  try {
    if (typeof window !== "undefined") {
      window.__NEWBIZ_EVENTS__ = window.__NEWBIZ_EVENTS__ || [];
      window.__NEWBIZ_EVENTS__.push({
        event: eventName,
        at: new Date().toISOString(),
        ...enriched,
      });
      if (typeof window.fbq === "function" && SITE_CONFIG.metaPixelId) {
        window.fbq("trackCustom", eventName, enriched, { eventID: eventId });
      }
      if (typeof window.gtag === "function" && SITE_CONFIG.googleAdsId) {
        window.gtag("event", eventName, enriched);
      }
    }
  } catch {
    // 計測失敗でUIを止めない
  }
  return eventId;
}

function applyDynamicHeroFromParams() {
  const params = new URLSearchParams(window.location.search);
  const areaRaw = (params.get("area") || params.get("pref") || "").trim().slice(0, 20);
  const angle = (params.get("angle") || "").trim();

  const normalizedPref = normalizePrefecture(areaRaw);
  if (normalizedPref) {
    state.answers.prefecture = normalizedPref;
  }

  const kickerEl = document.getElementById("hero-kicker");
  const titleEl = document.getElementById("hero-title");
  const leadEl = document.getElementById("hero-lead");
  if (!titleEl) return;

  if (areaRaw) {
    kickerEl.textContent = `${areaRaw}の実家・空き家をお持ちの方へ`;
    titleEl.innerHTML = `<span class="hero-loss-line">知らないと最大200万円以上の大損!?</span>${areaRaw}の実家、実は<mark class="hero-mark">数百万円</mark>に変わるかも`;
  } else if (angle === "moshimo") {
    kickerEl.textContent = "放置すると税金最大6倍のリスク";
    titleEl.innerHTML = `<span class="hero-loss-line">知らないと最大200万円以上の大損!?</span>放置した実家、実は<mark class="hero-mark">数百万円</mark>に変わるかも`;
  } else if (angle === "subsidy") {
    kickerEl.textContent = "着工前の確認が必須です";
    titleEl.innerHTML = `<span class="hero-loss-line">申請しないと30〜50万円もらい損ね!?</span>昭和56年以前の実家、<mark class="hero-mark">補助金と買取額</mark>を30秒チェック`;
  } else if (angle === "noukigu") {
    kickerEl.textContent = "納屋の農機具を捨てる前に確認";
    titleEl.innerHTML = `<span class="hero-loss-line">丸投げ処分だと数十万円の大損!?</span>古いトラクター、<mark class="hero-mark">動かなくても現金化</mark>できるかも`;
    leadEl.innerHTML = "捨てる前に30秒チェックするだけ。<br />建物・家具・農機具の損しない順番がわかります。";
  }
}

function setupStickyCtaVisibility() {
  const sticky = document.getElementById("sticky-cta");
  const diag = document.getElementById("diagnosis-section");
  if (!sticky || !diag || !("IntersectionObserver" in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        sticky.classList.toggle("is-hidden", entry.isIntersecting);
      });
    },
    { threshold: 0.15 }
  );
  io.observe(diag);
}

function choiceCard(field, value, label, sub, iconKey, { autoAdvance = true, row = false } = {}) {
  const isSelected = state.answers[field] === value ? "is-selected" : "";
  const iconSvg = ICONS[iconKey] || "";
  return `
    <button type="button" class="choice-btn ${row ? "is-row" : ""} ${isSelected}" data-field="${field}" data-value="${value}" data-advance="${autoAdvance ? "1" : "0"}">
      <span class="choice-illus" aria-hidden="true">${iconSvg}</span>
      <span class="choice-copy">
        <span class="choice-label">${label}</span>
        <span class="choice-sub">${sub}</span>
      </span>
    </button>
  `;
}

function multiCard(value, label, sub, iconKey, isSelected) {
  const iconSvg = ICONS[iconKey] || "";
  return `
    <button type="button" class="choice-btn is-row ${isSelected ? "is-selected" : ""}" data-multi="${value}">
      <span class="choice-illus" aria-hidden="true">${iconSvg}</span>
      <span class="choice-copy">
        <span class="choice-label">${isSelected ? "✓ " : ""}${label}</span>
        <span class="choice-sub">${sub}</span>
      </span>
    </button>
  `;
}

function scrollToDiagnosisTop() {
  const target = document.getElementById("diagnosis-section");
  if (!target || typeof target.scrollIntoView !== "function") return;
  try {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch {
    target.scrollIntoView(true);
  }
}

function renderStep() {
  const root = document.getElementById("diagnosis-app");
  if (!root) return;

  if (state.hasInteracted) {
    scrollToDiagnosisTop();
  }

  if (state.step > state.totalSteps) {
    renderResult(root);
    return;
  }

  const pct = Math.round((state.step / state.totalSteps) * 100);
  let bodyHtml = "";

  if (state.step === 1) {
    bodyHtml = `
      <h2 class="step-title">Q1. 物件との関係を選んでください</h2>
      <p class="step-help">タップすると次の質問へ進みます</p>
      <div class="visual-grid cols-1">
        ${choiceCard("relation", "owner", "所有者本人・相続予定の親族", "ご本人・ご両親の実家", "owner", { row: true })}
        ${choiceCard("relation", "family", "家族でこれから相談中", "将来の処分を先に把握", "family", { row: true })}
        ${choiceCard("relation", "other", "賃貸・参考調べ", "所有権はないが参考まで", "other", { row: true })}
      </div>
    `;
  } else if (state.step === 2) {
    const prefOptions = PREFECTURES.map(
      (p) => `<option value="${p}" ${state.answers.prefecture === p ? "selected" : ""}>${p}</option>`
    ).join("");
    const regionBlocks = REGION_GROUPS.map(
      (g) => `
        <div class="region-group">
          <div class="region-name">${g.name}</div>
          <div class="pref-chip-wrap">
            ${g.prefs
              .map(
                (p) =>
                  `<button type="button" class="pref-chip ${state.answers.prefecture === p ? "is-selected" : ""}" data-pref-quick="${p}">${p.replace(/[都府県]$/, "")}</button>`
              )
              .join("")}
          </div>
        </div>
      `
    ).join("");

    bodyHtml = `
      <h2 class="step-title">Q2. 物件がある都道府県を選んでください</h2>
      <p class="step-help">都道府県ボタンを1タップすると、そのまま次へ進みます</p>
      <div class="region-grid">${regionBlocks}</div>
      <div class="pref-select-wrap">
        <label class="field-label" for="pref-select">リストから選ぶ場合</label>
        <select id="pref-select" class="select-input">
          <option value="">都道府県を選択してください</option>
          ${prefOptions}
        </select>
      </div>
      <div class="step-actions">
        <button type="button" class="btn btn-secondary" data-action="prev">← 前の質問へ</button>
        <button type="button" class="btn btn-next" data-action="next" ${!state.answers.prefecture ? "disabled" : ""}>次へ進む →</button>
      </div>
    `;
  } else if (state.step === 3) {
    bodyHtml = `
      <h2 class="step-title">Q3. 建物の「構造」と「広さ」はどれに近いですか？</h2>
      <p class="step-help">一般的な一戸建ては「木造・26〜35坪」が目安です</p>
      <div class="sub-group-title">① 建物の構造を選ぶ</div>
      <div class="visual-grid cols-3">
        ${choiceCard("structure", "wood", "木造", "一戸建ての多く", "wood", { autoAdvance: false })}
        ${choiceCard("structure", "steel", "鉄骨造", "坪4.2〜6.8万円", "steel", { autoAdvance: false })}
        ${choiceCard("structure", "rc", "鉄筋RC造", "坪6.2〜9.5万円", "rc", { autoAdvance: false })}
      </div>
      <div class="sub-group-title">② おおよその広さを選ぶ（タップで次へ）</div>
      <div class="visual-grid">
        ${choiceCard("size", "small", "〜25坪", "2LDK〜3LDK・平屋", "size_s")}
        ${choiceCard("size", "medium", "26〜35坪", "一般的な実家", "size_m")}
        ${choiceCard("size", "large", "36〜50坪", "大きめの実家", "size_l")}
        ${choiceCard("size", "xlarge", "51坪以上", "農家住宅・二世帯", "size_xl")}
      </div>
    `;
  } else if (state.step === 4) {
    bodyHtml = `
      <h2 class="step-title">Q4. 建物の築年数はどれに近いですか？</h2>
      <p class="step-help">昭和56年以前の木造は補助金の対象候補です</p>
      <div class="visual-grid cols-1">
        ${choiceCard("age", "old_quake", "昭和56年（1981年）以前", "築45年以上・解体補助金の対象候補", "old_quake", { row: true })}
        ${choiceCard("age", "mid_age", "昭和57年〜平成12年", "築25〜44年・比較が必須", "mid_age", { row: true })}
        ${choiceCard("age", "newer", "築25年未満・まだ住める", "解体せず売却が有利になりやすい", "newer", { row: true })}
      </div>
    `;
  } else if (state.step === 5) {
    bodyHtml = `
      <h2 class="step-title">Q5. 前の道路や周りの環境は？</h2>
      <p class="step-help">道幅で解体費が20〜35％変わります</p>
      <div class="visual-grid cols-1">
        ${choiceCard("road", "normal", "普通の道幅（車が通れる）", "一般的な住宅地", "road_ok", { row: true })}
        ${choiceCard("road", "narrow", "道が狭い・再建築不可かも", "車が入りにくい・坂道など", "road_narrow", { row: true })}
        ${choiceCard("road", "dense", "隣家とかなり密集", "建物同士が近い", "road_dense", { row: true })}
      </div>
    `;
  } else if (state.step === 6) {
    const selected = state.answers.items;
    bodyHtml = `
      <h2 class="step-title">Q6. 家具や農機具は残っていますか？</h2>
      <p class="step-help">当てはまるものをすべて選んで「次へ」</p>
      <div class="visual-grid cols-1">
        ${multiCard("furniture", "家具・荷物がそのまま残っている", "片付け費（15〜70万円目安）を試算", "furniture", selected.includes("furniture"))}
        ${multiCard("noukigu", "納屋に古い農機具がある", "捨てる前に買取額を確認", "noukigu", selected.includes("noukigu"))}
        ${multiCard("empty", "ほぼ空っぽ・片付け済み", "片付け費0円で計算", "empty", selected.includes("empty"))}
      </div>
      <div class="step-actions">
        <button type="button" class="btn btn-secondary" data-action="prev">← 戻る</button>
        <button type="button" class="btn btn-next" data-action="next" ${selected.length === 0 ? "disabled" : ""}>次へ進む →</button>
      </div>
    `;
  } else if (state.step === 7) {
    bodyHtml = `
      <h2 class="step-title">Q7. いつ頃の解決をお考えですか？</h2>
      <p class="step-help">最後です。タップですぐ結果が出ます</p>
      <div class="visual-grid cols-1">
        ${choiceCard("timeline", "asap", "なるべく早く（3ヶ月以内）", "税金や管理の負担を早く減らしたい", "time_fast", { row: true })}
        ${choiceCard("timeline", "within_6m", "半年以内を目安に検討", "家族と相談しながら比べたい", "time_mid", { row: true })}
        ${choiceCard("timeline", "research", "1年以上先・まずは相場確認", "将来のために目安を知りたい", "time_later", { row: true })}
      </div>
    `;
  }

  const backButtonHtml =
    state.step > 1 && state.step !== 2 && state.step !== 6
      ? `<div class="step-actions"><button type="button" class="btn btn-secondary" data-action="prev">← 前の質問へ</button></div>`
      : "";

  root.innerHTML = `
    <div class="progress-header">
      <span>カンタン相場＆補助金診断</span>
      <span class="step-pill">ステップ ${state.step} / ${state.totalSteps}</span>
    </div>
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" style="width: ${pct}%"></div>
    </div>
    <div class="${state.hasInteracted ? "step-stage" : ""}">
      ${bodyHtml}
      ${backButtonHtml}
    </div>
  `;

  bindStepEvents(root);
}

function bindStepEvents(root) {
  root.querySelectorAll("[data-field]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const field = btn.dataset.field;
      const value = btn.dataset.value;
      const advance = btn.dataset.advance === "1";

      if (state.step === 1 && !state.answers.relation) {
        trackEvent("DiagnosisStart", { relation: value });
      }

      state.hasInteracted = true;
      state.answers[field] = value;

      if (advance) {
        state.hasInteracted = true;
      state.step += 1;
        if (state.step > state.totalSteps) {
          trackEvent("DiagnosisComplete", {
            prefecture: state.answers.prefecture,
            structure: state.answers.structure,
            size: state.answers.size,
            age: state.answers.age,
            road: state.answers.road,
            timeline: state.answers.timeline,
          });
        }
      }
      renderStep();
    });
  });

  const prefSelect = root.querySelector("#pref-select");
  if (prefSelect) {
    prefSelect.addEventListener("change", () => {
      state.answers.prefecture = prefSelect.value;
      const nextBtn = root.querySelector('[data-action="next"]');
      if (nextBtn) nextBtn.disabled = !state.answers.prefecture;
    });
  }

  root.querySelectorAll("[data-pref-quick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.answers.prefecture = btn.dataset.prefQuick;
      state.hasInteracted = true;
      state.step += 1;
      renderStep();
    });
  });

  root.querySelectorAll("[data-multi]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.multi;
      let current = [...state.answers.items];
      if (value === "empty") {
        current = current.includes("empty") ? [] : ["empty"];
      } else {
        current = current.filter((v) => v !== "empty");
        if (current.includes(value)) {
          current = current.filter((v) => v !== value);
        } else {
          current.push(value);
        }
      }
      state.answers.items = current;
      renderStep();
    });
  });

  const prevBtn = root.querySelector('[data-action="prev"]');
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step = Math.max(1, state.step - 1);
      renderStep();
    });
  }

  const nextBtn = root.querySelector('[data-action="next"]');
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step += 1;
      renderStep();
    });
  }
}

function renderCtaCard(ctaKey, isTop, res) {
  const item = AFFILIATE_LINKS[ctaKey];
  if (!item) return "";

  const isExcludedPref =
    Array.isArray(item.excludedPrefectures) &&
    res.summary.prefecture &&
    item.excludedPrefectures.includes(res.summary.prefecture);

  const eventId = generateEventId(`cta_${ctaKey}`);
  const trackedUrl = buildTrackedAffiliateUrl(item.url, item.clickIdParam, state.attribution, eventId);
  const hasUrl = Boolean(trackedUrl);

  const buttonHtml = hasUrl
    ? `<a href="${trackedUrl}" class="btn btn-primary" target="_blank" rel="noopener noreferrer sponsored" data-cta="${ctaKey}" data-event-id="${eventId}">${item.label} →</a>`
    : `<button type="button" class="btn btn-primary" data-cta-preview="${ctaKey}" data-event-id="${eventId}">${item.label}（提携リンク設定後に有効化）</button>`;

  const pendingNote = hasUrl
    ? ""
    : `<p class="cta-pending">※現在は公開テスト画面です。ASP提携リンクを config/affiliates.js へ登録すると、クリックIDを引き継いだ状態で査定ページへ遷移します。</p>`;

  const areaWarning = isExcludedPref
    ? `<p class="cta-pending">※${res.summary.prefecture}の一部エリア（離島など）は本窓口の対象外となる場合があります。対応エリアが広い他の窓口もあわせてご確認ください。</p>`
    : "";

  const eligibilityNote = res.qualification.isEligibleLead
    ? ""
    : `<p class="cta-pending">※所有者ご本人またはご親族の同意がない場合、査定・見積もりをお受けいただけない場合があります。</p>`;

  const guideHtml = item.nextStepGuide
    ? `<p class="cta-guide">次の画面の流れ：${item.nextStepGuide}</p>`
    : "";

  return `
    <div class="cta-card ${isTop && !isExcludedPref ? "is-top" : ""}">
      <span class="cta-badge">${isTop && !isExcludedPref ? "★ 今回の条件で最優先おすすめ｜" : ""}${item.badge}</span>
      ${buttonHtml}
      ${guideHtml}
      ${areaWarning}
      ${pendingNote}
      ${eligibilityNote}
      <p class="cta-phone">※${item.phoneNotice}</p>
    </div>
  `;
}

function renderDirectLeadFormSection(res) {
  return `
    <div class="direct-form-box">
      <span class="cta-badge">★ 診断内容を引き継いでそのまま無料比較（二度手間なし）</span>
      <h3 class="step-title">入力済みの診断条件を使って、そのまま無料査定・相見積もりを依頼する</h3>
      <p class="step-help">
        すでに選んだ条件（${res.summary.prefecture}／${res.summary.structureLabel}／${res.summary.sizeLabel}）を引き継ぐため、残りは下の3項目だけです。
      </p>
      <form id="direct-lead-form" class="direct-form" novalidate>
        <div class="form-row">
          <label class="field-label" for="dl-city">物件の市区町村（例：さいたま市大宮区）</label>
          <input id="dl-city" name="city" type="text" class="text-input" placeholder="例：〇〇市〇〇町" required />
        </div>
        <div class="form-row">
          <label class="field-label" for="dl-name">お名前</label>
          <input id="dl-name" name="name" type="text" class="text-input" placeholder="例：山田 太郎" required />
        </div>
        <div class="form-row">
          <label class="field-label" for="dl-phone">お電話番号（査定結果・確認のご連絡先）</label>
          <input id="dl-phone" name="phone" type="tel" class="text-input" placeholder="例：09012345678（ハイフンなし）" required />
        </div>
        <label class="consent-row">
          <input id="dl-consent" name="consentThirdParty" type="checkbox" />
          <span>
            入力した氏名・電話番号・物件条件が、査定および解体見積もりの実施を目的として提携する買取業者・解体業者（最大3社）へ第三者提供されること、ならびにプライバシーポリシーに同意します。
          </span>
        </label>
        <div id="dl-errors" class="form-errors" role="alert" hidden></div>
        <button type="submit" class="btn btn-primary">この条件で無料査定・相見積もりを申し込む →</button>
      </form>
    </div>
  `;
}

function renderResult(root) {
  const res = calculateDiagnosis(state.answers);
  const c = res.costs;
  const isAsIsHighlight = res.strategy.code === "as_is_first";

  const zanchibutsuLine = res.summary.hasZanchibutsu
    ? `<li>残置物撤去の目安：${c.zanchibutsuMin}〜${c.zanchibutsuMax}万円</li>`
    : `<li>残置物撤去の目安：0円（片付け済み想定）</li>`;

  const subsidyLine = c.subsidyApplicable
    ? `<li>解体補助金目安：▲${c.effectiveSubsidyMin}〜${c.effectiveSubsidyMax}万円（自治体枠・着工前申請必須）</li>`
    : `<li>解体補助金目安：自治体独自の老朽空き家制度を個別確認</li>`;

  const noukiguBlock = res.noukiguEstimate
    ? `
      <div class="notice-box">
        <strong>納屋の農機具は「捨てる前に買取査定」で＋${res.noukiguEstimate.min}〜${res.noukiguEstimate.max}万円超の可能性</strong>
        ${res.noukiguEstimate.message}
      </div>
    `
    : "";

  const guardBlock = res.qualification.leadGuardMessage
    ? `<div class="notice-box"><strong>ご依頼前のご注意</strong>${res.qualification.leadGuardMessage}</div>`
    : "";

  const areaBlock = `
    <div class="area-box">
      <strong>${res.summary.prefecture}エリアの相場・補助金ポイント</strong>
      ${res.areaProfile.note}
    </div>
  `;

  const actionAreaHtml =
    SITE_CONFIG.leadMode === "direct_form"
      ? renderDirectLeadFormSection(res)
      : `
        <h3 class="step-title">損しないための次の一手（すべて査定・見積もり無料）</h3>
        <p class="step-help">1社だけの言い値で決めると数十万円単位で差が出ます。該当する窓口を並べて比較するのが最も確実です。</p>
        <div class="cta-stack">
          ${res.recommendedCtas.map((key, idx) => renderCtaCard(key, idx === 0, res)).join("")}
        </div>
      `;

  root.innerHTML = `
    <div class="progress-header">
      <span>診断完了（${res.summary.prefecture}／${res.summary.structureLabel}／${res.summary.sizeLabel}）</span>
      <span class="step-pill">試算結果</span>
    </div>

    <div class="step-stage">
      <div class="result-banner">
        <h2>${res.strategy.headline}</h2>
        <p>${res.strategy.reason}</p>
      </div>

      <div class="result-visual-bar" aria-label="持ち出し費用の視覚比較">
        <div class="rv-row">
          <div class="rv-head"><span>パターン① 解体して更地にする場合の持ち出し</span><span>${c.netOutlayMin}〜${c.netOutlayMax}万円</span></div>
          <div class="rv-track"><div class="rv-fill is-kaitai" style="width: 92%"></div></div>
        </div>
        <div class="rv-row">
          <div class="rv-head"><span>パターン② 解体せずそのまま売る場合の持ち出し</span><span>原則 0円〜</span></div>
          <div class="rv-track"><div class="rv-fill is-sell" style="width: 8%"></div></div>
        </div>
      </div>

      <div class="compare-grid">
        <div class="compare-box ${!isAsIsHighlight ? "is-highlight" : ""}">
          <span class="compare-tag">パターン① 解体して更地にする場合</span>
          <h3 class="compare-title">想定持ち出し費用（実質目安）</h3>
          <p class="price-big">${c.netOutlayMin}〜${c.netOutlayMax}万円</p>
          <p class="price-sub">補助金適用前の総額目安：${c.totalOutlayMin}〜${c.totalOutlayMax}万円</p>
          <ul class="detail-list">
            <li>解体本体＋付帯工事（地域補正込）：${c.kaitaiMin}〜${c.kaitaiMax}万円</li>
            ${zanchibutsuLine}
            ${subsidyLine}
          </ul>
        </div>

        <div class="compare-box ${isAsIsHighlight ? "is-highlight" : ""}">
          <span class="compare-tag">パターン② 解体せずそのまま売る場合</span>
          <h3 class="compare-title">解体費・片付け費の持ち出し</h3>
          <p class="price-big">原則 0円〜</p>
          <p class="price-sub">老朽化・残置物あり・再建築不可でも専門買取なら査定可能</p>
          <ul class="detail-list">
            <li>解体工事の手配や補助金申請の手間が不要</li>
            <li>家具や家財を置いたまま引き渡せる業者が多い</li>
            <li>査定額を見てから「解体とどっちが得か」決められる</li>
          </ul>
        </div>
      </div>

      ${areaBlock}
      ${noukiguBlock}

      <div class="notice-box">
        <strong>自治体補助金に関する大事な注意点（着工前申請が必須）</strong>
        ${res.subsidyNote}
        （※本試算は国内主要データに基づく概算レンジであり、実際の金額・補助金可否は現地調査および市区町村窓口での確認が必要です）
      </div>

      ${guardBlock}
      ${actionAreaHtml}

      <div class="step-actions">
        <button type="button" class="btn btn-secondary" data-action="restart">条件を変えてもう一度診断する</button>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-cta]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliateClick", {
        cta: el.dataset.cta,
        eventId: el.dataset.eventId,
        prefecture: res.summary.prefecture,
        strategy: res.strategy.code,
      });
    });
  });

  root.querySelectorAll("[data-cta-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliatePreviewClick", {
        cta: el.dataset.ctaPreview,
        eventId: el.dataset.eventId,
        prefecture: res.summary.prefecture,
      });
      alert("現在は公開準備プレビューです。ASP登録後に config/affiliates.js へ提携リンクを設定すると、クリックIDを引き継いで査定ページへ遷移します。");
    });
  });

  const directForm = root.querySelector("#direct-lead-form");
  if (directForm) {
    directForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const formData = new FormData(directForm);
      const check = validateDirectLeadForm({
        name: formData.get("name"),
        phone: formData.get("phone"),
        city: formData.get("city"),
        consentThirdParty: formData.get("consentThirdParty") === "on",
      });
      const errBox = root.querySelector("#dl-errors");
      if (!check.valid) {
        errBox.hidden = false;
        errBox.innerHTML = check.errors.map((m) => `<div>・${m}</div>`).join("");
        return;
      }
      errBox.hidden = true;
      const eventId = trackEvent("DirectLeadSubmit", {
        prefecture: res.summary.prefecture,
        strategy: res.strategy.code,
      });
      if (SITE_CONFIG.directFormEndpoint) {
        await fetch(SITE_CONFIG.directFormEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId,
            attribution: state.attribution,
            answers: state.answers,
            lead: {
              name: String(formData.get("name")).trim(),
              phone: check.normalizedPhone,
              city: String(formData.get("city")).trim(),
              consentThirdParty: true,
            },
          }),
        });
      }
      directForm.innerHTML =
        `<div class="result-banner"><h2>お申し込みを受け付けました</h2><p>ご入力いただいた条件をもとに、提携窓口より確認のご連絡を差し上げます。</p></div>`;
    });
  }

  const restartBtn = root.querySelector('[data-action="restart"]');
  if (restartBtn) {
    restartBtn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step = 1;
      state.answers = {
        relation: "",
        prefecture: "",
        structure: "wood",
        size: "",
        age: "",
        road: "",
        items: [],
        timeline: "",
      };
      renderStep();
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  state.attribution = captureAndLoadAttribution();
  applyDynamicHeroFromParams();
  setupStickyCtaVisibility();
  renderStep();
});
