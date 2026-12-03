import { dev } from "$app/environment";
import { isBlockedBot, isProbePath } from "$lib/server/perimeter.js";

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://hits.madebypablo.app",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob: data: https://kpab.fm https://ice2.somafm.com",
  "connect-src 'self' https://hits.madebypablo.app https://geocoding-api.open-meteo.com https://api.open-meteo.com https://en.wikipedia.org https://kpab.fm https://openrouter.ai",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
];
const CSP = (
  dev ? CSP_DIRECTIVES : [...CSP_DIRECTIVES, "upgrade-insecure-requests"]
).join("; ");

function applyHeaders(headers, pathname) {
  if (!dev) {
    headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  headers.set("Content-Security-Policy", CSP);
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/pet/") ||
    pathname === "/version.json"
  ) {
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
}

/** @type {import('@sveltejs/kit').Handle} */
export async function handle({ event, resolve }) {
  const { pathname } = event.url;

  if (isProbePath(pathname)) {
    return new Response("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  if (
    pathname !== "/robots.txt" &&
    pathname !== "/sitemap.xml" &&
    !pathname.startsWith("/.well-known/")
  ) {
    const ua = event.request.headers.get("user-agent") || "";
    if (isBlockedBot(ua)) {
      return new Response("Forbidden", {
        status: 403,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "private, no-store",
          Vary: "User-Agent",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }
  }

  const response = await resolve(event);
  applyHeaders(response.headers, pathname);
  return response;
}
