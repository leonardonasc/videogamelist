"use client";

import Image from "next/image";
import { useCallback } from "react";
import { directImage } from "./cover";

/** Arte do jogo atrás da página inteira. Sem arte própria, usa a capa desfocada. */
export function GameBackground({ backdrop, cover }: { backdrop: string | null; cover: string | null }) {
  const src = backdrop ?? cover;
  if (!src) return null;
  return (
    <div aria-hidden data-game-background className="fixed inset-0 -z-10 overflow-hidden">
      <Image
        src={src}
        alt=""
        fill
        preload
        // A versão desfocada não precisa de resolução.
        sizes={backdrop ? "100vw" : "256px"}
        unoptimized={directImage(src)}
        className={`object-cover ${backdrop ? "object-top" : "scale-125 blur-3xl"}`}
      />
      <div className="absolute inset-0 bg-linear-to-b from-bg/20 via-bg/45 to-bg/85" />
    </div>
  );
}

/** Tinge a interface com a cor do jogo ou do perfil enquanto a página está na tela. `bars` tinge também os gráficos. */
export function GameColors({ hue, bars }: { hue: number; bars?: boolean }) {
  // O Next mantém páginas visitadas ocultas no DOM; sem isto a cor vazaria para as outras.
  const toggle = useCallback((style: HTMLStyleElement | null) => {
    if (!style) return;
    style.media = "";
    return () => {
      style.media = "not all";
    };
  }, []);
  const color = (lightness: number, chroma: number) => `oklch(${lightness} ${chroma} ${hue})`;
  const bar = (lightness: number, chroma: number) => (bars ? `;--c-bar:${color(lightness, chroma)}` : "");
  return (
    <style ref={toggle}>{`
:root{--c-bg:${color(0.19, 0.03)};--c-panel:${color(0.25, 0.04)};--c-raised:${color(0.33, 0.045)};--c-line:${color(0.36, 0.045)};--c-field:${color(0.32, 0.04)};--c-control:${color(0.43, 0.06)};--c-accent:${color(0.82, 0.14)};--c-text:${color(0.79, 0.025)};--c-mute:${color(0.7, 0.03)}${bar(0.55, 0.09)}}
html[data-theme="light"]{--c-bg:${color(0.965, 0.015)};--c-panel:${color(0.99, 0.006)};--c-raised:${color(0.91, 0.03)};--c-line:${color(0.86, 0.035)};--c-field:${color(0.995, 0.004)};--c-control:${color(0.88, 0.04)};--c-accent:${color(0.46, 0.13)};--c-text:${color(0.42, 0.03)};--c-mute:${color(0.48, 0.03)}${bar(0.7, 0.09)}}
`}</style>
  );
}
