"use client";

import Image from "next/image";
import { useCallback } from "react";
import { palette, type ProfileColor } from "@/lib/color";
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
export function GameColors({ color, bars }: { color: ProfileColor; bars?: boolean }) {
  // O Next mantém páginas visitadas ocultas no DOM; sem isto a cor vazaria para as outras.
  const toggle = useCallback((style: HTMLStyleElement | null) => {
    if (!style) return;
    style.media = "";
    return () => {
      style.media = "not all";
    };
  }, []);
  const { dark, light } = palette(color, bars);
  const css = (vars: Record<string, string>) => Object.entries(vars).map(([name, value]) => `${name}:${value}`).join(";");
  return <style ref={toggle}>{`:root{${css(dark)}}html[data-theme="light"]{${css(light)}}`}</style>;
}
