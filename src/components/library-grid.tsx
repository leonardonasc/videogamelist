"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import type { GameCard, StatusKey } from "@/lib/shared";
import { PlatformIcon } from "./platform-icon";
import { Poster } from "./poster";
import { useApp } from "./providers";
import { LikedMark, Stars } from "./stars";

type Item = { game: GameCard; status: StatusKey | null; rating: number | null; liked: boolean; hours: number | null; platform: string | null; platinum: boolean };

/**
 * Jogos da conta de alguém. Com a página aberta, a ordem não muda: dar nota ou trocar o status atualiza
 * o jogo no lugar, e a nova ordenação só vale na próxima visita. Use `key` para recomeçar ao trocar filtro ou página.
 */
export function LibraryGrid({ items, ownerId, details, showHours }: { items: Item[]; ownerId: string; details?: boolean; showHours?: boolean }) {
  const { viewer, library } = useApp();
  const mine = viewer?.id === ownerId;
  const [frozen, setFrozen] = useState(false);
  const [source, setSource] = useState(items);
  const [shown, setShown] = useState(items);
  if (source !== items) {
    setSource(items);
    if (frozen) {
      const fresh = new Map(items.map((i) => [i.game.id, i]));
      const kept = new Set(shown.map((i) => i.game.id));
      // Quem saiu do filtro continua à vista; quem chegou (da Steam, por exemplo) entra no fim.
      setShown([...shown.map((i) => fresh.get(i.game.id) ?? i), ...items.filter((i) => !kept.has(i.game.id))]);
    } else setShown(items);
  }
  // O Next esconde a página em vez de desmontar: ao sair, a ordem volta a acompanhar o servidor.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- acompanha a página aparecer e sumir
    setFrozen(true);
  }, []);
  useLayoutEffect(() => () => setFrozen(false), []);

  return (
    <ul className="poster-grid">
      {shown.map((item) => {
        const own = mine && library ? library.entries[item.game.id] : undefined;
        // Removido da conta.
        if (mine && library && !own) return null;
        const e = { ...item, ...own };
        return (
          <li key={e.game.id}>
            <Poster game={e.game} platinum={e.platinum} owner={{ id: ownerId, status: e.status }} />
            {details && (
              <p className="mt-1 flex min-h-5 items-center gap-1.5 text-sm">
                <Stars rating={e.rating} /> <LikedMark liked={e.liked} />
                <span className="ml-auto flex shrink-0 items-center gap-1.5 text-mute">
                  {/* Nota, horas e símbolo não cabem juntos embaixo da capa. */}
                  {!!e.hours && (!e.rating || showHours) && <span className="tabular-nums">{Math.max(1, Math.round(e.hours)).toLocaleString("pt-BR")}h</span>}
                  {e.platform && !(e.rating && e.hours && showHours) && <PlatformIcon name={e.platform} />}
                </span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
