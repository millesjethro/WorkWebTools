"use strict";

function bulkInstagramPostUrl(value) {
  if (typeof value !== "string") return null;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || !/^(www\.)?instagram\.com$/i.test(url.hostname)) return null;
  const post = /^\/(?:[^/]+\/)?(p|reel|reels|tv)\/([\w-]+)\/?$/i.exec(url.pathname);
  if (!post) return null;
  const section = post[1].toLowerCase() === "reels" ? "reel" : post[1].toLowerCase();
  return `https://www.instagram.com/${section}/${post[2]}/`;
}

function bulkTikTokPostId(value) {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || !/^(?:(?:www|m)\.)?tiktok\.com$/i.test(url.hostname)) return null;
  return /^\/@[^/]+\/(?:video|photo)\/(\d+)\/?$/.exec(url.pathname)?.[1] ?? null;
}

function bulkPostDateOnly(value) {
  const date = typeof value === "string" && /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(value.trim())?.[1];
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

function bulkInstagramDateFromHtml(html, postUrl) {
  // A detached template keeps third-party HTML inert, including scripts and embedded resources.
  const template = document.createElement("template");
  template.innerHTML = html;
  const content = template.content;
  const canonical = content.querySelector('link[rel="canonical"]')?.getAttribute("href")
    || content.querySelector('meta[property="og:url"]')?.content;
  if (canonical && bulkInstagramPostUrl(canonical) !== postUrl) return null;

  for (const meta of content.querySelectorAll('meta[property="article:published_time"], meta[itemprop="datePublished"], meta[itemprop="uploadDate"]')) {
    const date = bulkPostDateOnly(meta.content);
    if (date) return date;
  }
  for (const script of content.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try { data = JSON.parse(script.textContent); } catch { continue; }
    const items = Array.isArray(data) ? data : data?.["@graph"] || [data];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const types = [item?.["@type"]].flat();
      if (!types.some(type => ["SocialMediaPosting", "Article", "VideoObject", "ImageObject"].includes(type))) continue;
      const url = item.url || item.mainEntityOfPage?.["@id"];
      if (url && bulkInstagramPostUrl(url) !== postUrl) continue;
      const date = bulkPostDateOnly(item.datePublished || item.uploadDate);
      if (date) return date;
    }
  }

  for (const time of content.querySelectorAll("a[href] time[datetime]")) {
    const url = URL.parse(time.closest("a").getAttribute("href"), postUrl);
    if (!url || bulkInstagramPostUrl(url.href) !== postUrl || url.searchParams.has("comment_id") || url.searchParams.has("reply_comment_id")) continue;
    const date = bulkPostDateOnly(time.dateTime);
    if (date) return date;
  }
  return null;
}

async function fetchBulkInstagramDate(postUrl) {
  const response = await fetch(postUrl, {credentials: "omit", redirect: "error", signal: AbortSignal.timeout(5000)});
  return response.ok ? bulkInstagramDateFromHtml(await response.text(), postUrl) : null;
}
