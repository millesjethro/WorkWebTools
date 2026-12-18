"use strict";

const TIKTOK_POST_DATE_SELECTOR = "#media-card-0 > div > div:nth-of-type(2) > div:nth-of-type(2) > div > div:nth-of-type(1) > div:nth-of-type(3) > span";

function tiktokPostDateFromLabel(label, year = new Date().getFullYear()) {
  const text = (label || "").replace(/^\s*[·•]\s*/, "").trim();
  const numeric = /^(?:(\d{4})[-/.])?(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}))?$/.exec(text);
  if (numeric && !(numeric[1] && numeric[4])) {
    return formatTikTokPostDate(numeric[1] || numeric[4] || year, numeric[2], numeric[3]);
  }

  const named = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(text);
  if (!named) return null;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    .indexOf(named[1].slice(0, 3).toLowerCase()) + 1;
  return formatTikTokPostDate(named[3] || year, month, named[2]);
}

function formatTikTokPostDate(year, month, day) {
  const value = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

function tiktokPostDateFromId(postId, now = new Date()) {
  if (!/^\d{18,20}$/.test(postId || "")) return null;
  // The high 32 bits of a standard TikTok post ID hold Unix seconds.
  const date = new Date(Number(BigInt(postId) >> 32n) * 1000);
  if (!Number.isFinite(date.getTime()) || date.getFullYear() < 2016 || date > now.getTime() + 86400000) return null;
  return formatTikTokPostDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}
