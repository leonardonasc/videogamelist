import "server-only";
import { cacheLife } from "next/cache";
import sharp from "sharp";
import { TIMEOUT, USER_AGENT } from "./external";

/** Matiz e croma OKLCH de um pixel sRGB. */
function oklch(r: number, g: number, b: number) {
  const linear = [r, g, b].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  const lms = [
    [0.4122214708, 0.5363325363, 0.0514459929],
    [0.2119034982, 0.6806995451, 0.1073969566],
    [0.0883024619, 0.2817188376, 0.6299787005],
  ].map((row) => Math.cbrt(row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2]));
  const a = 1.9779984951 * lms[0] - 2.428592205 * lms[1] + 0.4505937099 * lms[2];
  const bb = 0.0259040371 * lms[0] + 0.7827717662 * lms[1] - 0.808675766 * lms[2];
  return { chroma: Math.hypot(a, bb), hue: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

/** Matiz que domina a arte do jogo, ou null se ela for praticamente em preto e branco. */
export async function getArtHue(url: string): Promise<number | null> {
  "use cache";
  cacheLife("max");
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const pixels = await sharp(Buffer.from(await res.arrayBuffer())).resize(48, 48, { fit: "cover" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
    const size = 15;
    const bins = Array.from({ length: 360 / size }, () => 0);
    for (let i = 0; i < pixels.length; i += 3) {
      const { chroma, hue } = oklch(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (chroma > 0.04) bins[Math.floor(hue / size) % bins.length] += chroma;
    }
    const best = bins.indexOf(Math.max(...bins));
    return bins[best] > 10 ? best * size + size / 2 : null;
  } catch (e) {
    console.error("[tema]", e instanceof Error ? e.message : e);
    cacheLife("minutes");
    return null;
  }
}
