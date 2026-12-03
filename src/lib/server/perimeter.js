// Shared perimeter guard for iconmakeit:
// - Gold-tier search/social/citation bot allowlist FIRST
// - Bad bot / scraper / scanner 403 block
// - Exploit/probe path instant 404
// - Origin check + Netlify/Cloudflare-safe client IP + bounded rate limiter

import { dev } from "$app/environment";

export const ALLOWED_ORIGINS = new Set([
  "https://iconmakeit.app",
  "https://www.iconmakeit.app",
]);

const GOOD_BOT_RE =
  /googlebot|google-inspectiontool|storebot-google|bingbot|msnbot|applebot(?!-extended)|duckduckbot|kagi|teclis|marginalia|qwant|mojeek|seznam|naver|yeti|brave|yandexbot|facebookexternalhit|facebot|meta-externalfetcher|twitterbot|discordbot|slackbot|telegrambot|whatsapp|linkedinbot|pinterest|redditbot|bluesky|cardyb|mastodon|pleroma|misskey|signal|embedly|iframely|oembed|skypeuripreview|snapchat|bingpreview|vkshare|oai-searchbot|chatgpt-user|perplexitybot|perplexity-user|claude-searchbot|claude-user|duckassistbot|mistralai-user|indexnow|chrome-lighthouse|pagespeed|playwright|curl/i;

const BAD_BOT_RE =
  /gptbot|claudebot|anthropic-ai|claude-web|ccbot|bytespider|google-extended|applebot-extended|meta-externalagent|facebookbot|amazonbot|amzn-searchbot|diffbot|omgili|cohere-ai|cohere-training-data-crawler|mistralai-training|youbot|ai2bot|imagesiftbot|webzio|timpibot|kangaroo bot|pangubot|img2dataset|kimibot|awariobot|awariosmartbot|awariorssbot|velenpublicwebcrawler|turnitinbot|magpie-crawler|ahrefsbot|ahrefssiteaudit|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|serpstatbot|barkrowler|seekportbot|zoominfobot|mauibot|megaindex|petalbot|baiduspider|sogou|yisouspider|rogerbot|seobilitybot|httrack|webcopier|sitesnagger|teleport|webzip|webstripper|scrapy|zgrab|masscan|nuclei|nikto|sqlmap|wpscan|dirbuster|gobuster|feroxbuster|ffuf|acunetix|nessus|openvas|nmap|censys|shodan|l9explore|l9tcpid/i;

const PROBE_PATH_RE =
  /^\/(?:wp-admin|wp-login|wp-content|wp-includes|xmlrpc\.php|wp-json|wordpress|phpmyadmin|pma|adminer|cgi-bin|boaform|vendor\/phpunit|actuator|solr|telescope|elfinder|fckeditor|\.(?:env|git|svn|hg|aws|ssh|htaccess|htpasswd|ds_store))|\.(?:php|phtml|asp|aspx|jsp|jspx|cgi|sql|bak|old|orig|swp)$/i;

export function isProbePath(pathname) {
  return PROBE_PATH_RE.test(pathname);
}

export function isBlockedBot(ua) {
  if (!ua) return false;
  if (GOOD_BOT_RE.test(ua)) return false;
  return BAD_BOT_RE.test(ua);
}

export function isAllowedOrigin(request) {
  if (dev) return true;
  const origin = request.headers.get("origin")?.trim() || "";
  if (origin) return ALLOWED_ORIGINS.has(origin);
  const fetchSite = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (fetchSite === "same-origin") return true;
  return false;
}

export function getClientIp(event) {
  const h = event.request.headers;
  if (
    process.env.NETLIFY === "true" ||
    process.env.DEPLOY_TARGET === "netlify"
  ) {
    const nf = h.get("x-nf-client-connection-ip")?.trim();
    if (nf) return nf;
  }
  if (process.env.TRUST_CF_CONNECTING_IP === "true") {
    const cf = h.get("cf-connecting-ip")?.trim();
    if (cf) return cf;
  }
  try {
    const addr = event.getClientAddress?.();
    if (addr) return addr;
  } catch {
    // ignore
  }
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}

const buckets = new Map();
const MAX_BUCKETS = 4096;

export function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    if (buckets.size > MAX_BUCKETS) {
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
  }
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count++;
  return true;
}

/** Reject dangerous SVG XML constructs (XXE, external entities, external hrefs, script tags) before rasterizing. */
export function isSafeSvg(svg) {
  if (typeof svg !== "string" || svg.length === 0 || svg.length > 512_000)
    return false;
  if (!svg.includes("<svg")) return false;
  if (/<!(?:DOCTYPE|ENTITY)/i.test(svg)) return false;
  if (/<script\b|<foreignObject\b/i.test(svg)) return false;
  if (
    /(?:xlink:)?href\s*=\s*["']\s*(?:https?:|file:|ftp:|javascript:|\/\/)/i.test(
      svg,
    )
  )
    return false;
  if (/url\(\s*["']?\s*(?:https?:|file:|\/\/)/i.test(svg)) return false;
  return true;
}
