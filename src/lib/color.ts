/** Cor escolhida para o perfil. A claridade não entra: é do tema, para o texto continuar legível. */
export type ProfileColor = {
  /** Matiz OKLCH, de 0 a 359. */
  hue: number;
  /** Intensidade em % da padrão: 0 é cinza, `MAX_CHROMA` é o mais vivo. */
  chroma: number;
};

export const MAX_CHROMA = 150;

/** Matiz e croma OKLCH de uma cor sRGB (0 a 255 por canal). */
export function oklch(r: number, g: number, b: number) {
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

/** Croma da amostra na intensidade padrão. */
const SWATCH_CHROMA = 0.115;

/** Amostra da cor, com claridade média. */
export const swatch = ({ hue, chroma }: ProfileColor) => `oklch(0.68 ${((SWATCH_CHROMA * chroma) / 100).toFixed(4)} ${hue})`;

/** Lê #RGB ou #RRGGBB (o # é opcional); null se não for uma cor. */
export function fromHex(text: string): ProfileColor | null {
  const digits = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text.trim())?.[1];
  if (!digits) return null;
  const full = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
  const color = oklch(...([0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number]));
  return { hue: Math.round(color.hue) % 360, chroma: Math.min(MAX_CHROMA, Math.round((color.chroma / SWATCH_CHROMA) * 100)) };
}

/** Cores da interface tingidas, para cada tema. `bars` tinge também os gráficos. */
export function palette({ hue, chroma }: ProfileColor, bars?: boolean) {
  const color = (lightness: number, c: number) => `oklch(${lightness} ${+((c * chroma) / 100).toFixed(4)} ${hue})`;
  const dark: Record<string, string> = {
    "--c-bg": color(0.19, 0.03),
    "--c-panel": color(0.25, 0.04),
    "--c-raised": color(0.33, 0.045),
    "--c-line": color(0.36, 0.045),
    "--c-field": color(0.32, 0.04),
    "--c-control": color(0.43, 0.06),
    "--c-accent": color(0.82, 0.14),
    "--c-text": color(0.79, 0.025),
    "--c-mute": color(0.7, 0.03),
  };
  const light: Record<string, string> = {
    "--c-bg": color(0.965, 0.015),
    "--c-panel": color(0.99, 0.006),
    "--c-raised": color(0.91, 0.03),
    "--c-line": color(0.86, 0.035),
    "--c-field": color(0.995, 0.004),
    "--c-control": color(0.88, 0.04),
    "--c-accent": color(0.46, 0.13),
    "--c-text": color(0.42, 0.03),
    "--c-mute": color(0.48, 0.03),
  };
  if (bars) {
    dark["--c-bar"] = color(0.55, 0.09);
    light["--c-bar"] = color(0.7, 0.09);
  }
  return { dark, light };
}
