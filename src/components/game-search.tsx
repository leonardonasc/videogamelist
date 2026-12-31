"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ActionRow, useSearch } from "./game-picker";

/** Busca da página de jogos: mostra os jogos enquanto a pessoa digita. Enter sem escolher abre todos os resultados. */
export function GameSearch({ defaultValue }: { defaultValue: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  // Só busca depois que a pessoa mexe no campo.
  const { games, done, error, stale } = useSearch(open ? term : "");
  const active = games.findIndex((g) => g.id === activeId);
  const showing = open && term.length >= 2;

  useEffect(() => {
    if (!showing) return;
    const outside = (e: PointerEvent) => {
      // O menu de cada jogo abre fora da lista: mexer nele não pode fechá-la.
      if (e.target instanceof Element && !box.current?.contains(e.target) && !e.target.closest("[role=menu]")) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [showing]);

  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <input
        type="search"
        name="q"
        role="combobox"
        aria-expanded={showing}
        aria-controls="jogos-encontrados"
        aria-activedescendant={active >= 0 ? `jogo-achado-${active}` : undefined}
        aria-label="Buscar jogos"
        autoComplete="off"
        placeholder="Nome do jogo"
        maxLength={80}
        className="field"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveId(null);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            if (games.length) setActiveId(games[(active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + games.length) % games.length].id);
          } else if (e.key === "Escape" && showing) {
            e.preventDefault();
            setOpen(false);
          } else if (e.key === "Tab") setOpen(false);
          else if (e.key === "Enter" && showing && games[active]) {
            e.preventDefault();
            router.push(`/jogo/${games[active].slug}`);
          }
        }}
      />
      {showing && (
        <div className="dialog absolute inset-x-0 top-full z-30 mt-1 rounded-md border border-line bg-panel p-1.5 shadow-[0_8px_30px_rgb(0_0_0/0.45)] light:shadow-[0_8px_30px_rgb(20_40_60/0.2)]">
          <ul id="jogos-encontrados" role="listbox" aria-label="Jogos encontrados" className={`max-h-[min(26rem,55dvh)] overflow-y-auto ${stale ? "opacity-60" : ""}`}>
            {games.map((game, i) => (
              <ActionRow key={game.id} game={game} id={`jogo-achado-${i}`} active={i === active} onPick={() => router.push(`/jogo/${game.slug}`)} onActive={() => setActiveId(game.id)} />
            ))}
          </ul>
          <p role="status" className="px-2 py-1 text-sm text-mute">
            {!done
              ? games.length && !stale ? "Buscando mais…" : "Buscando…"
              : error
                ? "A busca não respondeu por completo. Tente de novo em instantes."
                : games.length
                  ? "Enter mostra todos os resultados."
                  : `Nenhum jogo encontrado para “${query.trim()}”.`}
          </p>
        </div>
      )}
    </div>
  );
}

/** Filtra a coleção pelo nome enquanto a pessoa digita. */
export function LibrarySearch({ path, params, defaultValue }: { path: string; params: Record<string, string>; defaultValue: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (value: string) => {
    const q = value.trim();
    const qs = new URLSearchParams({ ...params, ...(q && { q }) }).toString();
    start(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
  };
  return (
    <form
      role="search"
      action={path}
      aria-busy={pending}
      className="min-w-0 flex-1 basis-56"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        go(String(new FormData(e.currentTarget).get("q") ?? ""));
      }}
    >
      <input
        type="search"
        name="q"
        aria-label="Buscar nesta coleção"
        placeholder="Buscar nesta coleção"
        autoComplete="off"
        maxLength={80}
        defaultValue={defaultValue}
        onChange={(e) => {
          const { value } = e.target;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => go(value), 250);
        }}
        className="field h-9 py-1"
      />
    </form>
  );
}
