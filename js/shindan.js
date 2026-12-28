import {
  calculateDiagnosis,
  normalizePrefecture,
  validateDirectLeadForm,
} from "./calculator.js";
import { AFFILIATE_LINKS, SITE_CONFIG } from "../config/affiliates.js";
import { initLiveTicker } from "./live-counter.js";
import {
  buildTrackedAffiliateUrl,
  captureAndLoadAttribution,
  generateEventId,
  getPrimaryClickId,
} from "./tracking.js";

const REGIONS = [
  { id: "hokkaido_tohoku", label: "北海道・東北", sub: "北海道・宮城など", prefs: ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"] },
  { id: "kanto", label: "関東", sub: "東京・神奈川など", prefs: ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"] },
  { id: "hokuriku_koshin", label: "北陸・甲信越", sub: "新潟・長野など", prefs: ["新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県"] },
  { id: "tokai", label: "東海", sub: "愛知・静岡など", prefs: ["愛知県", "静岡県", "岐阜県", "三重県"] },
  { id: "kansai", label: "関西", sub: "大阪・兵庫など", prefs: ["大阪府", "兵庫県", "京都府", "滋賀県", "奈良県", "和歌山県"] },
  { id: "chugoku", label: "中国", sub: "広島・岡山など", prefs: ["広島県", "岡山県", "山口県", "島根県", "鳥取県"] },
  { id: "shikoku", label: "四国", sub: "香川・愛媛など", prefs: ["香川県", "愛媛県", "徳島県", "高知県"] },
  { id: "kyushu_okinawa", label: "九州・沖縄", sub: "福岡・熊本など", prefs: ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"] },
];

const ACTION_COPY = {
  wakeari: {
    desc: "解体費も片付け費も0円で、<br />そのまま売れる金額を確認する",
    descEmpty: "解体費をかけず、そのまま<br />売れる金額を先に確認する",
    btnHtml: "そのまま買取の金額を<br />無料チェック",
  },
  kaitai: {
    desc: "補助金が使える解体業者を<br />複数社で比べて最安を知る",
    descNoSub: "複数の解体業者で見積もりを<br />比べて最安を知る",
    btnHtml: "解体補助金と最安見積もりを<br />無料確認",
    btnHtmlNoSub: "解体費用の最安見積もりを<br />無料確認",
  },
  noukigu: {
    desc: '壊す前に、納屋の古い農機具を<br />現金化できるか確認する <span class="nowrap">（1万〜50万円超の例）</span>',
    btnHtml: "農機具の出張買取額を<br />無料チェック",
  },
};

const state = {
  step: 1, // 1:地方 2:都道府県 3:立場 4:構造と広さ 5:築年数 6:道路 7:荷物と農機具 8:時期 9:結果
  totalSteps: 8,
  hasInteracted: false,
  selectedRegionId: "",
  attribution: {},
  answers: {
    prefecture: "",
    relation: "",
    structure: "wood",
    size: "",
    age: "",
    road: "",
    items: [],
    timeline: "",
  },
};

function scrollToTop(targetId = "shindan-top") {
  const el = document.getElementById(targetId) || document.getElementById("shindan-top");
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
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
 * URLパラメータ ?area= / ?pref= をXSS安全なDOM操作でタイトルへ反映
 */
function applyUrlPreset() {
  const params = new URLSearchParams(window.location.search);
  const areaRaw = (params.get("area") || params.get("pref") || "").trim().slice(0, 16);
  const pref = normalizePrefecture(areaRaw);
  const titleEl = document.getElementById("sd-title");
  if (pref) {
    state.answers.prefecture = pref;
    const region = REGIONS.find((r) => r.prefs.includes(pref));
    if (region) state.selectedRegionId = region.id;
    state.step = 3;
    if (titleEl) {
      titleEl.textContent = "";
      titleEl.appendChild(document.createTextNode(`${pref}の空き家、`));
      titleEl.appendChild(document.createElement("br"));
      const accent = document.createElement("span");
      accent.className = "sd-h1-accent";
      accent.textContent = "詳細相場シミュレーター";
      titleEl.appendChild(accent);
    }
  }
}

function render() {
  const root = document.getElementById("shindan-app");
  if (!root) return;

  if (state.step > state.totalSteps) {
    renderResult(root);
    if (state.hasInteracted) {
      scrollToTop("shindan-app");
    }
    return;
  }

  if (state.hasInteracted) {
    scrollToTop("shindan-top");
  }

  const pct = Math.round((state.step / state.totalSteps) * 100);
  let headerLabel = "物件の地域を選択";
  let body = "";

  if (state.step === 1) {
    headerLabel = "まずは物件の地域を選択";
    body = `
      <h2 class="sd-q">お家はどの地域にありますか？</h2>
      <p class="sd-help">地域をタップするとすぐ次へ進みます</p>
      <div class="sd-grid-2">
        ${REGIONS.map(
          (r) => `
            <button type="button" class="sd-btn-tile" data-region="${r.id}">
              <span class="sd-tile-title is-nowrap">${r.label}</span>
              <span class="sd-tile-sub">${r.sub}</span>
            </button>
          `
        ).join("")}
      </div>
    `;
  } else if (state.step === 2) {
    const region = REGIONS.find((r) => r.id === state.selectedRegionId) || REGIONS[1];
    headerLabel = `${region.label}の都道府県`;
    body = `
      <h2 class="sd-q">都道府県を選んでください</h2>
      <p class="sd-help">地域ごとの解体単価と補助金目安を反映します</p>
      <div class="sd-grid-2">
        ${region.prefs
          .map(
            (p) => `
              <button type="button" class="sd-btn-tile ${state.answers.prefecture === p ? "is-selected" : ""}" data-pref="${p}">
                <span class="sd-tile-title is-nowrap">${p}</span>
              </button>
            `
          )
          .join("")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 地域を選び直す</button>
      </div>
    `;
  } else if (state.step === 3) {
    headerLabel = `${state.answers.prefecture || "全国"}｜物件との関係`;
    body = `
      <h2 class="sd-q">物件との関係はどれですか？</h2>
      <p class="sd-help">タップすると次の質問へ進みます</p>
      <div class="sd-grid-1">
        ${tileBtn("relation", "owner", "所有者本人・相続予定の親族", "ご本人またはご両親の実家")}
        ${tileBtn("relation", "family", "家族で今後について相談中", "将来の処分を先に確認")}
        ${tileBtn("relation", "other", "賃貸・参考調べ", "所有権はないが参考まで")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
      </div>
    `;
  } else if (state.step === 4) {
    headerLabel = "建物の構造と広さ";
    body = `
      <h2 class="sd-q">建物の構造と広さを選んでください</h2>
      <p class="sd-help">一般的な実家は「木造・26〜35坪」です</p>
      <div class="sd-sub-head">① 建物の構造</div>
      <div class="sd-grid-2">
        ${tileBtn("structure", "wood", "木造", "一戸建ての多く", false)}
        ${tileBtn("structure", "steel", "鉄骨造", "坪4.2〜6.8万円", false)}
        ${tileBtn("structure", "rc", "鉄筋RC造", "坪6.2〜9.5万円", false)}
      </div>
      <div class="sd-sub-head">② おおよその広さ（タップで次へ）</div>
      <div class="sd-grid-2">
        ${tileBtn("size", "small", "〜25坪", "2LDK〜3LDK")}
        ${tileBtn("size", "medium", "26〜35坪", "一般的な実家")}
        ${tileBtn("size", "large", "36〜50坪", "大きめの実家")}
        ${tileBtn("size", "xlarge", "51坪以上", "農家住宅・二世帯")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
      </div>
    `;
  } else if (state.step === 5) {
    headerLabel = "築年数（補助金判定）";
    body = `
      <h2 class="sd-q">建物の築年数はどれに近いですか？</h2>
      <p class="sd-help">昭和56年以前の木造は補助金の対象候補です</p>
      <div class="sd-grid-1">
        ${illusTileBtn("age", "old_quake", "昭和56年以前", "1981年以前・補助金の対象候補", "./images/illus-age-old.jpg")}
        ${illusTileBtn("age", "mid_age", "昭和57年〜平成12年", "築26〜44年・比較が必須", "./images/illus-age-mid.jpg")}
        ${illusTileBtn("age", "newer", "築25年未満・まだ住める", "解体せず売却が有利", "./images/illus-narrow-house.jpg")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
      </div>
    `;
  } else if (state.step === 6) {
    headerLabel = "前面道路・周辺環境";
    body = `
      <h2 class="sd-q">前の道路や周りの環境は？</h2>
      <p class="sd-help">道幅で解体費用が20〜35％変わります</p>
      <div class="sd-grid-1">
        ${illusTileBtn("road", "normal", "普通の道幅（車が通れる）", "一般的な住宅地", "./images/illus-old-house.jpg")}
        ${illusTileBtn("road", "narrow", "道が狭い・再建築不可かも", "重機が入りにくい・坂道など", "./images/illus-narrow-house.jpg")}
        ${tileBtn("road", "dense", "隣家とかなり密集", "建物同士が近い")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
      </div>
    `;
  } else if (state.step === 7) {
    const selected = state.answers.items;
    headerLabel = "荷物・農機具の有無";
    body = `
      <h2 class="sd-q">家具や農機具は残っていますか？</h2>
      <p class="sd-help">当てはまるものをすべて選んで「次へ」</p>
      <div class="sd-grid-1">
        ${multiIllusBtn("furniture", "家具・荷物がそのまま", "片付け費（15〜70万円目安）を試算", "./images/illus-furniture.jpg", selected.includes("furniture"))}
        ${multiIllusBtn("noukigu", "納屋に古い農機具あり", "捨てる前に買取額を確認", "./images/illus-tractor.jpg", selected.includes("noukigu"))}
        ${multiIllusBtn("empty", "ほぼ空っぽ・片付け済み", "片付け費0円で計算", "./images/illus-old-house.jpg", selected.includes("empty"))}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
        <button type="button" class="sd-btn sd-btn-next" data-action="next" ${selected.length === 0 ? "disabled" : ""}>次へ進む →</button>
      </div>
    `;
  } else if (state.step === 8) {
    headerLabel = "最後の質問です";
    body = `
      <h2 class="sd-q">いつ頃の解決をお考えですか？</h2>
      <p class="sd-help">タップするとすぐ結果が出ます（電話番号不要）</p>
      <div class="sd-grid-1">
        ${tileBtn("timeline", "asap", "なるべく早く（3ヶ月以内）", "税金や管理の負担を早く減らしたい")}
        ${tileBtn("timeline", "within_6m", "半年以内を目安に検討", "家族と相談しながら比べたい")}
        ${tileBtn("timeline", "research", "1年以上先・まずは相場確認", "将来のために目安を知りたい")}
      </div>
      <div class="sd-actions">
        <button type="button" class="sd-btn sd-btn-back" data-action="prev">← 戻る</button>
      </div>
    `;
  }

  root.innerHTML = `
    <div class="sd-card-bar">
      <img class="sd-avatar-bar" src="./images/chat-concierge.jpg" alt="" />
      <span class="sd-bar-title">${headerLabel}</span>
      <span class="sd-step-pill">${state.step} / ${state.totalSteps}</span>
    </div>
    <div class="sd-progress"><div class="sd-progress-fill" style="width:${pct}%"></div></div>
    <div class="sd-body">${body}</div>
  `;

  bindEvents(root);
}

function tileBtn(field, value, label, sub, autoAdvance = true) {
  const sel = state.answers[field] === value ? "is-selected" : "";
  return `
    <button type="button" class="sd-btn-tile is-left ${sel}" data-field="${field}" data-value="${value}" data-advance="${autoAdvance ? "1" : "0"}">
      <span class="sd-tile-title">${label}</span>
      <span class="sd-tile-sub">${sub}</span>
    </button>
  `;
}

function illusTileBtn(field, value, label, sub, img) {
  const sel = state.answers[field] === value ? "is-selected" : "";
  return `
    <button type="button" class="sd-btn-tile is-row ${sel}" data-field="${field}" data-value="${value}" data-advance="1">
      <img class="sd-tile-art" src="${img}" alt="" width="66" height="66" />
      <span>
        <span class="sd-tile-title">${label}</span>
        <span class="sd-tile-sub">${sub}</span>
      </span>
    </button>
  `;
}

function multiIllusBtn(value, label, sub, img, sel) {
  return `
    <button type="button" class="sd-btn-tile is-row ${sel ? "is-selected" : ""}" data-multi="${value}">
      <img class="sd-tile-art" src="${img}" alt="" width="66" height="66" />
      <span>
        <span class="sd-tile-title">${sel ? "✓ " : ""}${label}</span>
        <span class="sd-tile-sub">${sub}</span>
      </span>
    </button>
  `;
}

function bindEvents(root) {
  root.querySelectorAll("[data-region]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.selectedRegionId = btn.dataset.region;
      trackEvent("DiagnosisStart", { region: state.selectedRegionId, page: "shindan" });
      state.step = 2;
      render();
    });
  });

  root.querySelectorAll("[data-pref]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.hasInteracted = true;
      state.answers.prefecture = btn.dataset.pref;
      state.step = 3;
      render();
    });
  });

  root.querySelectorAll("[data-field]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.hasInteracted = true;
      const field = btn.dataset.field;
      const value = btn.dataset.value;
      state.answers[field] = value;
      if (btn.dataset.advance === "1") {
        state.step += 1;
        if (state.step > state.totalSteps) {
          trackEvent("DiagnosisComplete", {
            prefecture: state.answers.prefecture,
            structure: state.answers.structure,
            size: state.answers.size,
            age: state.answers.age,
            page: "shindan",
          });
        }
      }
      render();
    });
  });

  root.querySelectorAll("[data-multi]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.multi;
      let cur = [...state.answers.items];
      if (value === "empty") {
        cur = cur.includes("empty") ? [] : ["empty"];
      } else {
        cur = cur.filter((v) => v !== "empty");
        cur = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      }
      state.answers.items = cur;
      state.hasInteracted = false;
      render();
    });
  });

  const prev = root.querySelector('[data-action="prev"]');
  if (prev) {
    prev.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step = Math.max(1, state.step - 1);
      render();
    });
  }

  const next = root.querySelector('[data-action="next"]');
  if (next) {
    next.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step += 1;
      render();
    });
  }
}

function renderResult(root) {
  const res = calculateDiagnosis(state.answers);
  const c = res.costs;
  const hasZanchibutsu = res.summary.hasZanchibutsu;

  // 農機具ありの場合は農機具査定をSTEP1に（ただし沖縄など農機具対象外エリアは対応可能なそのまま買取をSTEP1にする）
  let order = [...res.recommendedCtas];
  if (res.summary.hasNoukigu) {
    order = res.areaProfile.isLimitedCoverage
      ? ["wakeari", "noukigu", "kaitai"]
      : ["noukigu", "wakeari", "kaitai"];
  }

  const bar1Label = hasZanchibutsu
    ? c.subsidyApplicable
      ? "解体・片付け費の目安（補助金前）"
      : "解体・片付け費の目安"
    : c.subsidyApplicable
    ? "解体費の目安（補助金前）"
    : "解体費の目安";

  const bar2Label = hasZanchibutsu ? "荷物そのまま買取の場合" : "そのまま買取の場合";

  const breakdownLine =
    hasZanchibutsu
      ? `<div class="res-subsidy-pill" style="margin-bottom:8px;background:#fff;border-color:#e6e0cf;color:#526361;">内訳：<span class="nowrap">解体 <strong>${c.kaitaiMin}〜${c.kaitaiMax}万円</strong></span> ＋ <span class="nowrap">片付け <strong>${c.zanchibutsuMin}〜${c.zanchibutsuMax}万円</strong></span></div>`
      : "";

  const subsidyNote = c.subsidyApplicable
    ? `<div class="res-subsidy-pill">
        解体補助金 <strong class="nowrap">${c.effectiveSubsidyMin}〜${c.effectiveSubsidyMax}万円</strong> の対象候補です。<br />
        補助金を使えた場合の実質負担：<strong class="nowrap net-strong">${c.netOutlayMin}〜${c.netOutlayMax}万円</strong>
      </div>`
    : "";

  const ctaSection =
    SITE_CONFIG.leadMode === "direct_form"
      ? `
        <form id="direct-lead-form" class="direct-form" novalidate>
          <div><label class="f-lbl" for="dl-city">物件の市区町村</label><input id="dl-city" name="city" type="text" placeholder="例：〇〇市〇〇町" required /></div>
          <div><label class="f-lbl" for="dl-name">お名前</label><input id="dl-name" name="name" type="text" placeholder="例：山田 太郎" required /></div>
          <div><label class="f-lbl" for="dl-phone">お電話番号（ハイフンなし）</label><input id="dl-phone" name="phone" type="tel" placeholder="例：09012345678" required /></div>
          <label class="consent-row">
            <input type="checkbox" name="consentThirdParty" />
            <span>査定・見積もりの実施を目的として、入力情報が提携する買取業者・解体業者（最大3社）へ第三者提供されることに同意します。</span>
          </label>
          <div id="dl-errors" class="form-errors" hidden></div>
          <button type="submit" class="btn-go is-orange"><span>この条件で無料査定・比較を申し込む</span><span class="btn-go-arrow" aria-hidden="true">→</span></button>
        </form>
      `
      : `
        <p class="res-order-title">あなたのお家でいちばんお金が残る順番</p>
        <div class="res-cta-stack">
          ${order
            .map((key, idx) => {
              const item = AFFILIATE_LINKS[key];
              const copy = ACTION_COPY[key];
              if (!item || !copy) return "";
              const isExcluded =
                Array.isArray(item.excludedPrefectures) && item.excludedPrefectures.includes(res.summary.prefecture);
              const eventId = generateEventId(`sd_${key}`);
              const url = buildTrackedAffiliateUrl(item.url, item.clickIdParam, state.attribution, eventId);
              const isFirst = idx === 0 && !isExcluded;
              let descHtml = copy.desc;
              let btnLabelHtml = copy.btnHtml;
              if (key === "wakeari" && !hasZanchibutsu) {
                descHtml = copy.descEmpty;
              } else if (key === "kaitai" && !c.subsidyApplicable) {
                descHtml = copy.descNoSub;
                btnLabelHtml = copy.btnHtmlNoSub;
              }
              const stepSub = isFirst
                ? "・まずはここから"
                : key === "kaitai"
                ? "・解体する場合の比較"
                : key === "noukigu"
                ? "・農機具がある場合"
                : "・あわせて比較";
              const btnInner = `<span>${btnLabelHtml}</span><span class="btn-go-arrow" aria-hidden="true">→</span>`;
              const btn = url
                ? `<a href="${url}" class="btn-go ${isFirst ? "is-orange" : ""}" target="_blank" rel="noopener noreferrer sponsored" data-cta="${key}" data-event-id="${eventId}">${btnInner}</a>`
                : `<button type="button" class="btn-go ${isFirst ? "is-orange" : ""}" data-cta-preview="${key}" data-event-id="${eventId}">${btnInner}</button>`;
              const areaWarn = isExcluded
                ? `<p class="res-area-warn">${res.summary.prefecture}の一部地域（離島など）は対象外の場合があります。</p>`
                : "";
              return `
                <div class="res-step-card ${isFirst ? "is-first" : ""}">
                  <span class="res-step-tag">STEP ${idx + 1}${stepSub}</span>
                  <p class="res-step-desc">${descHtml}</p>
                  ${btn}
                  ${areaWarn}
                </div>
              `;
            })
            .join("")}
        </div>
      `;

  root.innerHTML = `
    <div class="sd-card-bar">
      <img class="sd-avatar-bar" src="./images/chat-concierge.jpg" alt="" />
      <span class="sd-bar-title">${res.summary.prefecture}・${res.summary.structureLabel}の試算結果</span>
      <span class="sd-step-pill">診断完了</span>
    </div>
    <div class="sd-body">
      <div class="res-diff-banner">
        <p class="res-diff-label">${res.summary.prefecture}・${res.summary.sizeLabel}</p>
        <p class="res-diff-big">進め方で<br /><span class="nowrap">最大 ${c.totalOutlayMax}万円の差</span></p>
        <div class="res-bars">
          <div class="rb-row">
            <div class="rb-head">
              <span>${bar1Label}</span>
              <span class="is-red">${c.totalOutlayMin}〜${c.totalOutlayMax}万円</span>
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
        ${breakdownLine}
        ${subsidyNote}
      </div>

      <div class="res-point">
        <strong>${res.summary.prefecture}エリアの相場ポイント</strong>
        ${res.areaProfile.note}
      </div>

      ${
        res.noukiguEstimate
          ? `<div class="res-point"><strong>納屋の農機具は捨てる前に査定</strong>${res.noukiguEstimate.message}</div>`
          : ""
      }

      ${res.qualification.leadGuardMessage ? `<div class="res-point is-warn"><strong>ご注意</strong>${res.qualification.leadGuardMessage}</div>` : ""}

      ${ctaSection}

      <button type="button" class="btn-reset" data-action="restart">条件を変えてやり直す</button>
    </div>
  `;

  root.querySelectorAll("[data-cta]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliateClick", { cta: el.dataset.cta, eventId: el.dataset.eventId, page: "shindan" });
    });
  });

  root.querySelectorAll("[data-cta-preview]").forEach((el) => {
    el.addEventListener("click", () => {
      trackEvent("AffiliatePreviewClick", { cta: el.dataset.ctaPreview, eventId: el.dataset.eventId, page: "shindan" });
      alert("ASP提携リンクを設定すると、ここからそのまま無料査定へ進みます。");
    });
  });

  const directForm = root.querySelector("#direct-lead-form");
  if (directForm) {
    directForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(directForm);
      const check = validateDirectLeadForm({
        name: fd.get("name"),
        phone: fd.get("phone"),
        city: fd.get("city"),
        consentThirdParty: fd.get("consentThirdParty") === "on",
      });
      const errEl = root.querySelector("#dl-errors");
      if (!check.valid) {
        errEl.hidden = false;
        errEl.innerHTML = check.errors.map((m) => `<div>・${m}</div>`).join("");
        return;
      }
      errEl.hidden = true;
      trackEvent("DirectLeadSubmit", { prefecture: res.summary.prefecture, page: "shindan" });
      directForm.innerHTML = `<div class="res-point"><strong>受付完了しました</strong>ご入力内容をもとに提携窓口よりご連絡いたします。</div>`;
    });
  }

  const restart = root.querySelector('[data-action="restart"]');
  if (restart) {
    restart.addEventListener("click", () => {
      state.hasInteracted = true;
      state.step = 1;
      state.selectedRegionId = "";
      state.answers = {
        prefecture: "",
        relation: "",
        structure: "wood",
        size: "",
        age: "",
        road: "",
        items: [],
        timeline: "",
      };
      render();
    });
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    state.attribution = captureAndLoadAttribution();
    applyUrlPreset();
    initLiveTicker();
    render();
  });
}
