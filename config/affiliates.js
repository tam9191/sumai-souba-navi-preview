/**
 * アフィリエイト・計測・フェーズ切替設定ファイル
 * ここを差し替えるだけで全ページへ反映される。
 *
 * LEAD_MODE:
 * - "asp": 第1〜2段階（ASP送客・クローズド特単・クロス送客モード）
 * - "direct_form": 第3段階（自社フォーム一体型・直契約反響課金モード）
 *   ※direct_formを本番化する際は、事前に個人情報第三者提供の提供先リスト確定と法務チェック必須
 */
export const SITE_CONFIG = {
  siteName: "住まい相場ナビ｜実家・空き家 まるごと相場＆補助金診断",
  shortName: "住まい相場ナビ",
  domain: "sumai-souba-navi.com",
  operatorName: "住まい相場ナビ運営事務局",
  contactEmail: "sumaisoubanavi.info@gmail.com",
  lastUpdated: "2026年12月28日",
  leadMode: "asp", // "asp" | "direct_form"
  directFormEndpoint: "", // 第3段階で自社リード受信APIを設定
  metaPixelId: "", // Meta広告ピクセルID取得後に設定
  googleAdsId: "", // Google広告コンバージョンID取得後に設定（AW-XXXXXXXXX）
  yahooAdsId: "", // Yahoo!広告タグID取得後に設定
  lineTagId: "", // LINE Tag ID取得後に設定
  liveCounter: {
    enabled: true, // 審査・運用方針に応じて1行でON/OFF可能
    min: 30,
    max: 80,
  },
};

export const AFFILIATE_LINKS = {
  kaitai: {
    id: "kaitai",
    asp: "タウンライフ解体 / A8解体一括見積もり",
    label: "解体費用の無料相見積もりを取る（複数社比較）",
    badge: "解体費用＋補助金対応業者を比較",
    url: "", // 提携後にASPリンクを設定
    clickIdParam: "", // ASPのフリーパラメータ名（例: "free1" / "suid" / "a8" 等、CAPI・ポストバック連携時に設定）
    estimatedInputSeconds: 60,
    nextStepGuide: "提携先ページで「物件の市区町村・連絡先」を入力すると完了です（約60秒・完全無料）。",
    phoneNotice: "正確な概算と補助金対応可否の確認のため、提携業者から確認のお電話が1〜2回入る場合があります。",
    excludedPrefectures: ["沖縄県"], // 離島・対象外が多い県を事前警告（ASP実案件確定後に更新）
  },
  wakeari: {
    id: "wakeari",
    asp: "訳あり物件専門買取 / タウンライフ不動産",
    label: "解体せず・荷物そのままの買取相場を無料査定",
    badge: "解体費・片付け費0円で手放せる可能性",
    url: "", // 提携後にASPリンクを設定
    clickIdParam: "",
    estimatedInputSeconds: 60,
    nextStepGuide: "提携先ページで「物件エリア・連絡先」を入力するだけで机上査定の案内が届きます（約60秒・完全無料）。",
    phoneNotice: "物件状況の確認のため、専門買取業者から確認のお電話・SMSが入る場合があります。",
    excludedPrefectures: [],
  },
  noukigu: {
    id: "noukigu",
    asp: "農機具専門出張買取（afb / A8）",
    label: "納屋の農機具を無料出張査定する（動かなくてもOK）",
    badge: "捨てる前に1万〜50万円超の現金化チャンス",
    url: "", // 提携後にASPリンクを設定
    clickIdParam: "",
    estimatedInputSeconds: 45,
    nextStepGuide: "提携先ページで「お住まいの地域・農機具の種類」を選ぶだけです（約45秒・出張費無料）。",
    phoneNotice: "型式や保管場所の確認のため、買取専門店から折り返しのお電話が入る場合があります。",
    excludedPrefectures: ["沖縄県"],
  },
};
