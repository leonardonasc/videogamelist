"use client";

import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { setBanner } from "@/server/actions";
import type { BannerGame } from "@/server/queries";
import { directImage } from "./cover";
import { Dialog } from "./dialog";
import { report } from "./providers";

export type Banner = { gameId: number; gameName: string; url: string; position: number };

function Picture({ url, position = 25, sizes }: { url: string; position?: number; sizes: string }) {
  return <Image src={url} alt="" fill sizes={sizes} unoptimized={directImage(url)} className="object-cover" style={{ objectPosition: `50% ${position}%` }} />;
}

/** Botão que abre a escolha do banner entre as artes dos jogos da conta. */
export function BannerButton({ current, className = "btn h-8" }: { current: Banner | null; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <ImageIcon aria-hidden className="size-4" /> {current ? "Trocar banner" : "Escolher banner"}
      </button>
      {open && (
        <Dialog title="Banner do perfil" onClose={() => setOpen(false)}>
          <BannerPicker current={current} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function BannerPicker({ current, onDone }: { current: Banner | null; onDone: () => void }) {
  const [chosen, setChosen] = useState(current);
  const [query, setQuery] = useState("");
  const [games, setGames] = useState<BannerGame[] | "loading" | "error">("loading");
  const [pending, start] = useTransition();
  const term = query.trim();

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/banner?${new URLSearchParams({ q: term })}`, { signal: abort.signal })
        .then(async (res) => setGames(res.ok ? (await res.json()).games : "error"))
        .catch(() => !abort.signal.aborted && setGames("error"));
    }, term ? 200 : 0);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term]);

  const list = Array.isArray(games) ? games : [];
  const images = list.find((g) => g.id === chosen?.gameId)?.images ?? [];
  const save = (banner: Banner | null, message: string) =>
    start(async () => {
      if (await report(setBanner(banner && { gameId: banner.gameId, url: banner.url, position: banner.position }), message)) onDone();
    });

  return (
    <div className="space-y-4">
      <div className="relative aspect-[16/5] overflow-hidden rounded-md bg-raised">
        {chosen ? (
          <Picture url={chosen.url} position={chosen.position} sizes="700px" />
        ) : (
          <p className="flex size-full items-center justify-center px-4 text-center text-[15px]">Escolha um jogo abaixo para ver a prévia.</p>
        )}
      </div>
      {chosen && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex min-w-52 flex-1 items-center gap-3 text-sm">
            Altura
            <input
              type="range"
              min={0}
              max={100}
              value={chosen.position}
              onChange={(e) => setChosen({ ...chosen, position: Number(e.target.value) })}
              className="flex-1 accent-(--c-green)"
            />
          </label>
          <div className="flex items-center gap-2">
            {current && (
              <button type="button" disabled={pending} onClick={() => save(null, "Banner removido.")} className="px-2 text-sm text-mute hover:text-red">Remover</button>
            )}
            <button type="button" disabled={pending} onClick={() => save(chosen, "Banner atualizado.")} className="btn btn-green">
              {pending ? "Salvando…" : "Usar como banner"}
            </button>
          </div>
        </div>
      )}
      {chosen && images.length > 1 && (
        <div>
          <p className="mb-1.5 text-sm">Imagens de {chosen.gameName}</p>
          <ul className="flex gap-2 overflow-x-auto p-0.5 pb-2">
            {images.map((url, i) => (
              <li key={url} className="shrink-0">
                <button
                  type="button"
                  aria-label={`Imagem ${i + 1} de ${chosen.gameName}`}
                  aria-pressed={url === chosen.url}
                  onClick={() => setChosen({ ...chosen, url })}
                  className={`relative block h-16 w-28 overflow-hidden rounded-[4px] ${url === chosen.url ? "ring-2 ring-green" : "opacity-75 hover:opacity-100"}`}
                >
                  <Picture url={url} sizes="112px" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <input type="search" aria-label="Filtrar seus jogos" placeholder="Filtrar seus jogos" maxLength={80} value={query} onChange={(e) => setQuery(e.target.value)} className="field" />
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {list.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                aria-pressed={game.id === chosen?.gameId}
                onClick={() => setChosen({ gameId: game.id, gameName: game.name, url: game.images[0], position: 25 })}
                className="group block w-full text-left"
              >
                <span className={`relative block aspect-[16/7] overflow-hidden rounded-[4px] bg-raised ${game.id === chosen?.gameId ? "ring-2 ring-green" : ""}`}>
                  <Picture url={game.images[0]} sizes="220px" />
                </span>
                <span className="mt-1 block truncate text-sm group-hover:text-ink">{game.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <p role="status" className="text-sm text-mute">
          {games === "loading"
            ? "Carregando seus jogos…"
            : games === "error"
              ? "Não foi possível carregar seus jogos. Feche e tente de novo."
              : !games.length && (term ? `Nenhum jogo seu com “${term}” tem imagem de banner.` : "Coloque jogos na sua conta para usar a arte deles aqui.")}
        </p>
      </div>
    </div>
  );
}
