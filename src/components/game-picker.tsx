"use client";

import { Check, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { distance, type GameCard, STATUS, type UserCard, year } from "@/lib/shared";
import { Cover } from "./cover";
import { ContextArea, MenuButton } from "./menu";
import { PlatformIcons } from "./platform-icon";
import { useGameMenu, useStatusItems } from "./poster";
import { useApp } from "./providers";

type Found = { games: GameCard[]; companies: string[]; people: UserCard[]; done: boolean; error: boolean };
const NOTHING: Found = { games: [], companies: [], people: [], done: false, error: false };
// Vale enquanto a aba estiver aberta: apagar uma letra não refaz a busca. A chave inclui o tipo de busca.
const remembered = new Map<string, Found>();

async function ask<T>(term: string, part: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(`/api/search?${new URLSearchParams({ q: term, ...(part && { em: part }) })}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Consulta tudo ao mesmo tempo, mostrando cada parte quando chega. Com `everything`, também empresas e pessoas. */
export function useSearch(term: string, everything = false): Found & { stale: boolean } {
  const memory = `${everything ? "tudo" : "jogos"}:${term}`;
  const [state, setState] = useState<{ term: string; found: Found }>({ term: "", found: NOTHING });

  useEffect(() => {
    if (term.length < 2 || remembered.has(memory)) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      let found = NOTHING;
      const update = (patch: Partial<Found>) => {
        if (abort.signal.aborted) return;
        found = { ...found, ...patch };
        setState({ term, found });
      };
      // O que já está na tela só muda de lugar se chegar um nome mais parecido: ninguém clica no jogo errado.
      const add = (games: GameCard[]) => {
        const seen = new Set(found.games.map((g) => g.id));
        const all = [...found.games, ...games.filter((g) => !seen.has(g.id))];
        return { games: all.sort((a, b) => distance(a.name, term) - distance(b.name, term)).slice(0, 12) };
      };
      const early = ["conhecidos", "rapido"].map((part) =>
        ask<{ games: GameCard[] }>(term, part, abort.signal)
          .then(({ games }) => void (!found.done && games.length && update(add(games))))
          .catch(() => {}),
      );
      const catalog = ask<{ games: GameCard[]; error: boolean }>(term, "", abort.signal)
        .then(async ({ games, error }) => {
          if (error) await Promise.all(early);
          update({ ...add(games), error, done: true });
        })
        .catch(() => update({ error: true, done: true }));
      const others = everything
        ? [
            ask<{ companies: string[] }>(term, "empresas", abort.signal).then(update).catch(() => {}),
            ask<{ people: UserCard[] }>(term, "pessoas", abort.signal).then(update).catch(() => {}),
          ]
        : [];
      await Promise.all([catalog, ...others]);
      if (!abort.signal.aborted && !found.error) remembered.set(memory, found);
    }, 150);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term, everything, memory]);

  if (term.length < 2) return { ...NOTHING, done: true, stale: false };
  const ready = remembered.get(memory);
  if (ready) return { ...ready, stale: false };
  if (state.term === term) return { ...state.found, stale: false };
  // Continuando a mesma palavra, os resultados anteriores ficam na tela até os novos chegarem.
  const typing = state.term && (term.startsWith(state.term) || state.term.startsWith(term));
  return { ...(typing ? state.found : NOTHING), done: false, error: false, stale: true };
}

type RowProps = { game: GameCard; id: string; active: boolean; onPick: () => void; onActive: () => void };

function Row({ game, id, active, onPick, onActive, children, ...rest }: RowProps & { children?: React.ReactNode }) {
  return (
    <li role="none" {...rest} className={`flex items-center rounded ${active ? "bg-raised" : ""}`}>
      <div id={id} role="option" aria-selected={active} onClick={onPick} onPointerMove={onActive} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-1.5">
        <span className="w-8 shrink-0"><Cover game={game} sizes="32px" /></span>
        <span className="min-w-0">
          <span className="block truncate text-ink">{game.name} <span className="text-sm text-mute">{year(game.releaseDate)}</span></span>
          {game.platforms.length > 0 && <PlatformIcons names={game.platforms} />}
        </span>
      </div>
      {children}
    </li>
  );
}

/** Resultado com menu no botão direito e botão para colocar o jogo na conta sem sair da busca. */
export function ActionRow(props: RowProps) {
  const { game } = props;
  const app = useApp();
  const menu = useGameMenu(game);
  const statusItems = useStatusItems(game);
  const { status } = app.entryOf(game.id);
  return (
    <ContextArea entries={menu}>
      <Row {...props}>
        <MenuButton
          entries={app.viewer ? [...statusItems, "separator", { label: "Registrar ou escrever review…", onSelect: () => app.openLog(game) }] : menu}
          label={status ? `${game.name}: ${STATUS[status].label}. Mudar` : `Adicionar ${game.name}`}
          className="mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-control text-control-ink hover:brightness-110"
        >
          {status ? <Check className="size-4" style={{ color: STATUS[status].color }} /> : <Plus className="size-4" />}
        </MenuButton>
      </Row>
    </ContextArea>
  );
}

/** Campo de busca com resultados navegáveis por teclado. */
export function GamePicker({
  onPick,
  placeholder = "Nome do jogo",
}: {
  onPick: (game: GameCard) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  // Pelo id, para a seleção não pular quando chegam mais resultados.
  const [activeId, setActiveId] = useState<number | null>(null);
  const term = query.trim().toLowerCase();
  const { games, done, error, stale } = useSearch(term);
  const active = games.findIndex((g) => g.id === activeId);

  function pick(game: GameCard) {
    onPick(game);
    setQuery("");
    setActiveId(null);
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
        placeholder={placeholder}
        className="field"
        value={query}
        maxLength={80}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveId(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (games.length) setActiveId(games[(active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + games.length) % games.length].id);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (games[active]) pick(games[active]);
            else if (!stale && games[0]) pick(games[0]);
          }
        }}
      />
      <ul id="picker-results" role="listbox" aria-label="Resultados" className={`mt-1 ${stale ? "opacity-60" : ""}`}>
        {games.map((game, i) => (
          <Row key={game.id} game={game} id={`picker-${i}`} active={i === active} onPick={() => pick(game)} onActive={() => setActiveId(game.id)} />
        ))}
      </ul>
      <p role="status" className="min-h-6 px-2 pt-1 text-sm text-mute">
        {!done
          ? games.length && !stale ? "Buscando mais…" : "Buscando…"
          : error
            ? "A busca de jogos não respondeu por completo. Tente de novo em instantes."
            : term.length >= 2 && !games.length
              ? `Nenhum jogo encontrado para “${query.trim()}”.`
              : ""}
      </p>
    </div>
  );
}
