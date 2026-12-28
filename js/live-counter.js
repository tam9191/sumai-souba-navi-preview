import { SITE_CONFIG } from "../config/affiliates.js";

/**
 * 過去24時間の診断人数を30〜80人の自然な範囲で算出する（全ページ共通モジュール）
 * ・32bit安全演算（Math.imul）のみ使用（安全整数オーバーフローなし）
 * ・1日の滑らかな時間帯カーブ＋日別オフセットにより、15分切替でも急激に変動しない
 * @param {Date} now
 * @param {{ min?: number, max?: number }} opts
 */
export function computeLiveUserCount(now = new Date(), opts = {}) {
  const min = Number.isFinite(opts.min) ? opts.min : 30;
  const max = Number.isFinite(opts.max) ? opts.max : 80;
  const hourFloat = now.getHours() + Math.floor(now.getMinutes() / 15) * 0.25;

  // 滑らかな時間帯カーブ（深夜3時頃に底〜夕方15時頃に緩やかな山：38〜68人）
  const wave = Math.sin(((hourFloat - 9) / 24) * Math.PI * 2);
  const smoothBase = 53 + wave * 15;

  // 日別の緩やかなオフセット（-6〜+7人）
  const daySeed = now.getFullYear() * 400 + (now.getMonth() + 1) * 32 + now.getDate();
  const dayHash = (Math.imul(daySeed, 2654435761) >>> 0) % 14;
  const dayOffset = dayHash - 6;

  // 15分枠ごとのごく自然な微動（-2〜+2人）
  const slotSeed = daySeed * 100 + now.getHours() * 4 + Math.floor(now.getMinutes() / 15);
  const slotHash = (Math.imul(slotSeed, 1597334677) >>> 0) % 5;
  const microOffset = slotHash - 2;

  const raw = Math.round(smoothBase + dayOffset + microOffset);
  return Math.min(max, Math.max(min, raw));
}

export function initLiveTicker() {
  const cfg = SITE_CONFIG.liveCounter || { enabled: true, min: 30, max: 80 };
  const bar = document.getElementById("live-ticker");
  const countEl = document.getElementById("live-count");
  if (!cfg.enabled || !bar || !countEl) return;

  let current = computeLiveUserCount(new Date(), cfg);
  let ticks = 0;
  countEl.textContent = String(current);
  bar.hidden = false;

  // 滞在中にごく自然に1〜2人だけ増える（上限80人は絶対に超えない）
  const timer = setInterval(() => {
    if (bar.hidden || ticks >= 2 || current >= cfg.max) {
      clearInterval(timer);
      return;
    }
    ticks += 1;
    current = Math.min(cfg.max, current + 1);
    countEl.textContent = String(current);
  }, 32000);
}
