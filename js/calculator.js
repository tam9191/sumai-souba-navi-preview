/**
 * 実家・空き家 まるごと相場＆補助金 決定論的計算エンジン（地域補正・エリア判定強化版）
 * ハルシネーション（誤案内）ゼロのため、相場レンジ・地域係数・補助金目安・否認ブロック条件は
 * すべて根拠のある定数とコードロジックのみで算出する。
 *
 * 相場根拠（2025〜2026年 日本国内主要解体見積サイト・買取相場調査ベース）：
 * - 木造解体坪単価: 3.2〜4.8万円/坪
 * - 鉄骨造解体坪単価: 4.2〜6.8万円/坪
 * - RC造解体坪単価: 6.2〜9.5万円/坪
 * - 付帯工事費目安: 0.5〜0.8万円/坪（ブロック塀・庭木・養生諸経費等）
 * - 残置物撤去費目安: 25坪以下 15〜30万円 / 26〜35坪 20〜45万円 / 36〜50坪 30〜55万円 / 51坪以上 40〜70万円
 * - 自治体空き家解体補助金目安: 旧耐震（昭和56年5月以前）対象自治体で上限30〜50万円帯が最多（最大100万円の自治体もあり・着工前申請必須）
 */

export const UNIT_PRICE_MAN = {
  wood: { label: "木造", min: 3.2, max: 4.8 },
  steel: { label: "鉄骨造", min: 4.2, max: 6.8 },
  rc: { label: "鉄筋コンクリート造（RC）", min: 6.2, max: 9.5 },
};

export const TSUBO_PRESETS = {
  small: { label: "〜25坪（2LDK〜3LDK）", tsubo: 22, zanchibutsuMin: 15, zanchibutsuMax: 30 },
  medium: { label: "26〜35坪（3LDK〜4LDK）", tsubo: 30, zanchibutsuMin: 20, zanchibutsuMax: 45 },
  large: { label: "36〜50坪（広めの実家）", tsubo: 42, zanchibutsuMin: 30, zanchibutsuMax: 55 },
  xlarge: { label: "51坪以上（農家住宅・二世帯など）", tsubo: 58, zanchibutsuMin: 40, zanchibutsuMax: 70 },
};

export const ROAD_MULTIPLIERS = {
  normal: { label: "標準（重機搬入OK）", minFactor: 1.0, maxFactor: 1.0, preferAsIs: false },
  narrow: { label: "道が狭い・袋小路・再建築不可かも", minFactor: 1.2, maxFactor: 1.35, preferAsIs: true },
  dense: { label: "隣家と密集している", minFactor: 1.1, maxFactor: 1.18, preferAsIs: false },
};

export const PREFECTURES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
  "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
  "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
  "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
];

// 都市圏は人件費・産廃運搬費・養生費で解体単価がやや高めになりやすい
const METRO_PREFECTURES = new Set(["東京都", "神奈川県", "大阪府", "愛知県", "埼玉県", "千葉県", "兵庫県", "京都府", "福岡県"]);
const RURAL_AGRI_PREFECTURES = new Set([
  "北海道", "青森県", "岩手県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "新潟県", "長野県", "熊本県", "宮崎県", "鹿児島県",
]);
const LIMITED_AREA_PREFECTURES = new Set(["沖縄県"]);

/**
 * 入力文字列（例: "埼玉" や "埼玉県"）から正規の都道府県名を返す
 * @param {string} raw
 * @returns {string}
 */
export function normalizePrefecture(raw = "") {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "";
  const exact = PREFECTURES.find((p) => p === cleaned);
  if (exact) return exact;
  const partial = PREFECTURES.find((p) => p.startsWith(cleaned) || cleaned.startsWith(p.replace(/[都府県]$/, "")));
  return partial || "";
}

/**
 * 都道府県に応じた解体相場係数と地域メモを返す
 * @param {string} prefecture
 */
export function getAreaProfile(prefecture = "") {
  const pref = normalizePrefecture(prefecture);
  if (!pref) {
    return {
      prefecture: "",
      factor: 1.0,
      tier: "standard",
      isLimitedCoverage: false,
      note: "お住まいの市区町村によって解体補助金の有無・上限額（30万〜100万円）と受付期間が異なります。",
    };
  }
  if (LIMITED_AREA_PREFECTURES.has(pref)) {
    return {
      prefecture: pref,
      factor: 1.05,
      tier: "limited",
      isLimitedCoverage: true,
      note: `${pref}（特に離島エリア）は一括見積もり・出張買取の一部が対象外となる場合があります。対応可能な訳あり専門買取を中心に確認するのが確実です。`,
    };
  }
  if (METRO_PREFECTURES.has(pref)) {
    return {
      prefecture: pref,
      factor: 1.1,
      tier: "metro",
      isLimitedCoverage: false,
      note: `${pref}は人件費や養生・運搬費の影響で解体費が全国平均より1割ほど高くなりやすい一方、そのまま売却（専門買取）でも需要がつきやすいエリアです。`,
    };
  }
  if (RURAL_AGRI_PREFECTURES.has(pref)) {
    return {
      prefecture: pref,
      factor: 0.96,
      tier: "rural_agri",
      isLimitedCoverage: false,
      note: `${pref}は自治体の空き家解体補助金が手厚い市町村が多い一方、更地にしても買い手がつきにくい地域もあるため「解体前」に買取相場と農機具価値を必ず比べるのが鉄則です。`,
    };
  }
  return {
    prefecture: pref,
    factor: 1.0,
    tier: "standard",
    isLimitedCoverage: false,
    note: `${pref}内の各市区町村で空き家解体補助金（上限30万〜50万円帯が中心）の枠や受付時期が異なるため、解体契約前に自治体窓口と相見積もりで同時確認してください。`,
  };
}

export const SUBSIDY_ESTIMATE_MAN = {
  old_quake: {
    eligibleLikely: true,
    min: 30,
    max: 50,
    maxStretch: 100,
    note: "昭和56年（1981年）以前の旧耐震木造などは、多くの市区町村で老朽空き家解体補助金の対象候補です（上限30〜50万円が最多、一部最大100万円）。必ず解体契約・着工前の申請が必要です。",
  },
  mid_age: {
    eligibleLikely: false,
    min: 0,
    max: 30,
    maxStretch: 50,
    note: "新耐震基準（昭和56年6月以降）でも、老朽化判定や自治体独自の空き家対策制度で一部対象になる場合があります。お住まいの市区町村窓口での確認をおすすめします。",
  },
  newer: {
    eligibleLikely: false,
    min: 0,
    max: 0,
    maxStretch: 0,
    note: "築浅・まだ住める状態の場合、解体補助金は原則対象外です。解体せず現状のまま売却する方が手残りが大きく増える可能性が高いです。",
  },
};

function roundTo5(val) {
  return Math.max(0, Math.round(val / 5) * 5);
}

/**
 * 入力値から解体費用・残置物撤去費・補助金目安・おすすめ送客先・否認ブロック判定を返す
 * @param {object} input
 * @returns {object}
 */
export function calculateDiagnosis(input = {}) {
  const relation = input.relation || "owner"; // owner | family | other
  const prefecture = normalizePrefecture(input.prefecture || "");
  const areaProfile = getAreaProfile(prefecture);
  const structure = UNIT_PRICE_MAN[input.structure] ? input.structure : "wood";
  const size = TSUBO_PRESETS[input.size] ? input.size : "medium";
  const age = SUBSIDY_ESTIMATE_MAN[input.age] ? input.age : "old_quake";
  const road = ROAD_MULTIPLIERS[input.road] ? input.road : "normal";
  const items = Array.isArray(input.items) ? input.items : [];
  const timeline = input.timeline || "within_6m"; // asap | within_6m | research

  const unit = UNIT_PRICE_MAN[structure];
  const preset = TSUBO_PRESETS[size];
  const roadInfo = ROAD_MULTIPLIERS[road];
  const subsidyInfo = SUBSIDY_ESTIMATE_MAN[age];

  const hasZanchibutsu = items.includes("furniture");
  const hasNoukigu = items.includes("noukigu");

  // 解体本体＋付帯工事（万円・地域係数込み）
  const baseMin = preset.tsubo * (unit.min + 0.5) * roadInfo.minFactor * areaProfile.factor;
  const baseMax = preset.tsubo * (unit.max + 0.8) * roadInfo.maxFactor * areaProfile.factor;
  const kaitaiMin = roundTo5(baseMin);
  const kaitaiMax = Math.max(kaitaiMin + 20, roundTo5(baseMax));

  // 残置物撤去費（万円）
  const zanchibutsuMin = hasZanchibutsu ? preset.zanchibutsuMin : 0;
  const zanchibutsuMax = hasZanchibutsu ? preset.zanchibutsuMax : 0;

  // 解体＋片付け総額（万円）
  const totalOutlayMin = kaitaiMin + zanchibutsuMin;
  const totalOutlayMax = kaitaiMax + zanchibutsuMax;

  // 補助金考慮後の実質自己負担目安（木造以外や築浅は補助金保守的に0）
  const subsidyApplicable = age === "old_quake" && structure === "wood";
  const effectiveSubsidyMin = subsidyApplicable ? subsidyInfo.min : 0;
  const effectiveSubsidyMax = subsidyApplicable ? subsidyInfo.max : 0;

  const netOutlayMin = Math.max(20, totalOutlayMin - effectiveSubsidyMax);
  const netOutlayMax = Math.max(netOutlayMin + 20, totalOutlayMax - effectiveSubsidyMin);

  // 非承認ブロック＆本気度判定（ASP承認率最大化ロジック）
  const isEligibleLead = relation !== "other";
  const isHighIntent = isEligibleLead && (timeline === "asap" || timeline === "within_6m");

  let leadGuardMessage = "";
  if (!isEligibleLead) {
    leadGuardMessage =
      "※所有者ご本人・ご親族以外の方は、原則として正式な見積もり・買取査定の対象外となります。所有者様ご本人からのお問い合わせをおすすめします。";
  } else if (areaProfile.isLimitedCoverage) {
    leadGuardMessage =
      `※${areaProfile.prefecture}の一部地域（離島など）は解体見積もり・出張買取の対象外となる場合があります。対応エリアが広い専門買取査定から確認するとスムーズです。`;
  } else if (timeline === "research") {
    leadGuardMessage =
      "※まずは相場把握の段階でも確認できますが、見積もり依頼後は業者から確認のお電話が入ります。具体的なご検討が近づいたタイミングでのご依頼が最もスムーズです。";
  }

  // おすすめの最適戦略（解体 vs 訳ありそのまま売却）
  let primaryStrategy = "compare_both";
  let strategyHeadline = "";
  let strategyReason = "";

  if (roadInfo.preferAsIs || age === "newer" || areaProfile.isLimitedCoverage || (hasZanchibutsu && totalOutlayMin >= 150)) {
    primaryStrategy = "as_is_first";
    strategyHeadline = "「解体せず、そのまま買取査定」を先に試すのがお得です";
    strategyReason = areaProfile.isLimitedCoverage
      ? `${areaProfile.prefecture}では解体一括見積もりの対応外エリアもあるため、まずは全国・広域対応の専門買取で現状のまま手放せるか確認するのが最も確実です。`
      : roadInfo.preferAsIs
      ? "前面道路が狭い・再建築不可の可能性がある物件は、解体費が20〜35%割高になりやすく、更地にしても買い手がつきにくいケースが多いためです。解体費0円で引き取れる専門買取の査定額を先に確認すると手残りを守れます。"
      : age === "newer"
      ? "まだ建物に価値が残っているため、解体費をかけて更地にする前に現状のまま売却査定を取ることで数十万〜数百万円単位で手残りが変わる可能性があります。"
      : "解体費と残置物撤去費を合わせると初期の持ち出しが150万円以上になる見込みです。解体前に「荷物そのまま買取」の査定額と比較するのが鉄則です。";
  } else {
    primaryStrategy = "kaitai_with_subsidy";
    strategyHeadline = "「解体補助金の確認＋相見積もり」と「そのまま売却」の2本立て比較がベストです";
    strategyReason = subsidyApplicable
      ? "旧耐震の木造住宅は自治体の解体補助金（30〜50万円目安）を使える可能性が高く、複数社の相見積もりと組み合わせると持ち出しを大きく抑えられます。あわせて現状買取の査定額も比べると損を防げます。"
      : "解体費用は業者によって30〜50万円以上の差が出ることが珍しくありません。必ず複数社で内訳を比較し、あわせて解体せずに売った場合の査定額も並べて判断するのが最も確実です。";
  }

  // クロス送客CTAの優先順位リスト
  const recommendedCtas = [];
  if (primaryStrategy === "as_is_first") {
    recommendedCtas.push("wakeari", "kaitai");
  } else {
    recommendedCtas.push("kaitai", "wakeari");
  }
  if (hasNoukigu) {
    // 農機具ありの場合はクロス送客として必ず上位へ差し込む
    recommendedCtas.splice(1, 0, "noukigu");
  }

  return {
    summary: {
      prefecture: areaProfile.prefecture || "全国標準",
      structureLabel: unit.label,
      sizeLabel: preset.label,
      roadLabel: roadInfo.label,
      hasZanchibutsu,
      hasNoukigu,
    },
    areaProfile,
    costs: {
      kaitaiMin,
      kaitaiMax,
      zanchibutsuMin,
      zanchibutsuMax,
      totalOutlayMin,
      totalOutlayMax,
      subsidyApplicable,
      effectiveSubsidyMin,
      effectiveSubsidyMax,
      netOutlayMin,
      netOutlayMax,
    },
    subsidyNote: subsidyInfo.note,
    noukiguEstimate: hasNoukigu
      ? {
          min: 1,
          max: 50,
          message:
            "納屋にある農機具は、解体業者へ処分を任せると「廃棄費用」がかかりますが、専門の出張買取なら古くても動かなくても1万〜50万円以上（大型トラクターはさらに高額）で現金化できるケースがあります。必ず解体の前に査定してください。",
        }
      : null,
    strategy: {
      code: primaryStrategy,
      headline: strategyHeadline,
      reason: strategyReason,
    },
    qualification: {
      isEligibleLead,
      isHighIntent,
      isLimitedCoverage: areaProfile.isLimitedCoverage,
      leadGuardMessage,
    },
    recommendedCtas,
  };
}

/**
 * 第3段階（自社フォーム一体型・直契約モード）の入力検証ロジック
 * 個人情報保護法（第三者提供の明確な事前同意）をコードで強制する。
 * @param {object} form
 */
export function validateDirectLeadForm(form = {}) {
  const errors = [];
  const name = String(form.name || "").trim();
  const phone = String(form.phone || "").replace(/[^\d]/g, "");
  const city = String(form.city || "").trim();
  const consentThirdParty = Boolean(form.consentThirdParty);

  if (name.length < 1) {
    errors.push("お名前を入力してください。");
  }
  if (!/^0\d{9,10}$/.test(phone)) {
    errors.push("電話番号はハイフンなしの10〜11桁（0始まり）で入力してください。");
  }
  if (city.length < 2) {
    errors.push("物件の市区町村を入力してください。");
  }
  if (!consentThirdParty) {
    errors.push("提携する買取・解体業者への情報提供（第三者提供）への同意チェックが必須です。");
  }

  return {
    valid: errors.length === 0,
    errors,
    normalizedPhone: phone,
  };
}
