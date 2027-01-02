import "server-only";
import { cacheLife } from "next/cache";
import sharp from "sharp";
import { oklch } from "@/lib/color";
import { TIMEOUT, USER_AGENT } from "./external";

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
