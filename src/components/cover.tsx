"use client";

import Image from "next/image";
import { useState } from "react";
import type { GameCard } from "@/lib/shared";

/** A Wikimedia já entrega a imagem pequena; passar pelo otimizador só gastaria tempo. */
export const directImage = (url: string) => url.startsWith("https://upload.wikimedia.org/");

/** Capa 2:3. Sem imagem (ou se ela falhar), mostra o nome do jogo no lugar. */
export function Cover({ game, eager, sizes = "125px" }: { game: GameCard; eager?: boolean; sizes?: string }) {
  const [failed, setFailed] = useState(false);
  const url = failed ? null : game.coverUrl;
  // Caixas antigas têm outros formatos (quadradas, deitadas): aparecem inteiras, com a borda preenchida pela própria arte.
  const anyShape = !!url && directImage(url);
  return (
    <span className="relative block aspect-2/3 w-full overflow-hidden rounded-[4px] bg-raised shadow-[0_1px_3px_rgb(0_0_0/0.35)] after:absolute after:inset-0 after:rounded-[4px] after:border after:border-white/20">
      {url ? (
        <>
          {anyShape && <Image src={url} alt="" fill unoptimized loading={eager ? "eager" : "lazy"} className="scale-125 object-cover blur-md brightness-75" />}
          <Image
            src={url}
            alt={game.name}
            fill
            sizes={sizes}
            unoptimized={anyShape}
            loading={eager ? "eager" : "lazy"}
            className={anyShape ? "object-contain" : "object-cover"}
            // Pega também a falha ocorrida antes da hidratação.
            ref={(img) => {
              if (img?.complete && img.naturalWidth === 0) setFailed(true);
            }}
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        <span className="flex size-full items-center justify-center p-2 text-center text-xs leading-snug font-medium break-words text-ink">
          {game.name}
        </span>
      )}
    </span>
  );
}
