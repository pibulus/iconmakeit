// ===================================================================
// /pet/<id>/manifest.webmanifest — the pet's own PWA manifest.
// ===================================================================
//
// buttonspa's hosted-PWA pattern: the design is IN the URL, so the manifest
// regenerates from it per-request. scope + start_url pin to THIS pet's path,
// which makes every pet a distinct installable app — hatch three pets, get
// three home-screen guys.

import { json, error } from "@sveltejs/kit";
import { decodePetConfig } from "$lib/petCodec.js";
import { iconThemes } from "$lib/mascotThemes.js";

export const GET = ({ params }) => {
  const cfg = decodePetConfig(params.id);
  if (!cfg) throw error(404, "no such pet");

  const name = cfg.name || "little guy";
  const shortName = [...name].slice(0, 12).join("");
  const theme = cfg.customGradient
    ? cfg.customGradient.split(",")[0].split("@")[0]
    : iconThemes[cfg.theme]?.start || "#7c5cdb";
  const base = `/pet/${params.id}`;

  return json(
    {
      id: base,
      name: `${name} — a little glitch pet`,
      short_name: shortName,
      description: "a tiny alive icon, made with iconmakeit",
      start_url: base,
      scope: base,
      display: "standalone",
      display_override: ["standalone", "minimal-ui"],
      background_color: "#fff9ee",
      theme_color: theme,
      orientation: "portrait-primary",
      icons: [
        {
          src: `${base}/icon-192.png`,
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: `${base}/icon-512.png`,
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: `${base}/icon-192.png`,
          sizes: "192x192",
          type: "image/png",
          purpose: "maskable",
        },
        {
          src: `${base}/icon-512.png`,
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
        "Cache-Control": "public, max-age=86400",
      },
    },
  );
};
