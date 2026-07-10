// ===================================================================
// imageColour.js — taste an image: average colour → { name, hex }.
// ===================================================================
//
// Used by the feed interaction (drop an image on the stage/pet): the soul
// gets the human word ("warm orange") for its reaction line, and the colour
// engine gets the REAL hex so the little guy literally flashes the colour
// of what he just ate. Downscales to 16×16 — cheap and plenty.

/** Average colour of an image file → { name, hex }. Rejects on load failure. */
export function imageColour(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const d = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
      URL.revokeObjectURL(url);
      r /= n;
      g /= n;
      b /= n;
      resolve({ name: colourName({ r, g, b }), hex: toHex(r, g, b) });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image failed to load"));
    };
    img.src = url;
  });
}

function toHex(r, g, b) {
  return (
    "#" +
    [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")
  );
}

function colourName({ r, g, b }) {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  if (max - min < 25) return l < 70 ? "dark" : l > 185 ? "bright" : "grey";
  if (r >= g && r >= b) return g > b ? "warm orange" : "red";
  if (g >= r && g >= b) return "green";
  return "blue";
}
