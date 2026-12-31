"use client";

import { useEffect, useState } from "react";
import { type GameCard, year } from "@/lib/shared";
import { Cover } from "./cover";

/** Campo de busca com resultados navegáveis por teclado. */
export function GamePicker({
  onPick,
  onSubmit,
  autoFocus,
  placeholder = "Nome do jogo",
}: {
  onPick: (game: GameCard) => void;
  onSubmit?: (query: string) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; games: GameCard[]; error: boolean } | null>(null);
  const [active, setActive] = useState(-1);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: abort.signal });
        const data = res.ok ? await res.json() : { games: [], error: true };
        setResult({ query: term, ...data });
      } catch {
        if (!abort.signal.aborted) setResult({ query: term, games: [], error: true });
      }
      setActive(-1);
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term]);

  const games = term.length >= 2 ? (result?.games ?? []) : [];
  const loading = term.length >= 2 && result?.query !== term;

  function pick(game: GameCard) {
    onPick(game);
    setQuery("");
    setResult(null);
  }

  return (
    <div>
      <input
        type="search"
        role="combobox"
        aria-expanded={games.length > 0}
        aria-controls="picker-results"
        aria-activedescendant={active >= 0 ? `picker-${active}` : undefined}
        aria-label="Buscar jogo"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        className="field"
        value={query}
        maxLength={80}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (games.length) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : a < 0 ? 0 : -1) + games.length) % games.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (games[active]) pick(games[active]);
            else if (onSubmit && term) onSubmit(term);
            else if (!loading && games[0]) pick(games[0]);
          }
        }}
      />
      <ul id="picker-results" role="listbox" aria-label="Resultados" className="mt-1">
        {games.map((game, i) => (
          <li
            key={game.id}
            id={`picker-${i}`}
            role="option"
            aria-selected={i === active}
            onClick={() => pick(game)}
            onPointerMove={() => setActive(i)}
            className={`flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 ${i === active ? "bg-raised" : ""}`}
          >
            <span className="w-8 shrink-0"><Cover game={game} /></span>
            <span className="min-w-0 truncate text-ink">{game.name}</span>
            <span className="text-sm text-mute">{year(game.releaseDate)}</span>
          </li>
        ))}
      </ul>
      <p role="status" className="min-h-6 px-2 pt-1 text-sm text-mute">
        {loading
          ? "Buscando…"
          : term.length >= 2 && result?.error
            ? "A busca de jogos não respondeu. Tente de novo em instantes."
            : term.length >= 2 && !games.length
              ? `Nenhum jogo encontrado para “${term}”.`
              : onSubmit && games.length > 0
                ? "Enter mostra todos os resultados."
                : ""}
      </p>
    </div>
  );
}
