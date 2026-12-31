"use client";

import { Building2, type LucideIcon, Search } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { companyHref, type GameCard, normalize, type UserCard } from "@/lib/shared";
import { ActionRow, useSearch } from "./game-picker";
import { Avatar } from "./user";

export type Shortcut = { label: string; icon: LucideIcon; run: () => void };

const RECENT = "jogos-recentes";
const readRecent = (): GameCard[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(saved) ? saved.slice(0, 5) : [];
  } catch {
    return [];
  }
};
function remember(game: GameCard) {
  try {
    localStorage.setItem(RECENT, JSON.stringify([game, ...readRecent().filter((g) => g.id !== game.id)].slice(0, 5)));
  } catch {}
}

type Item = { key: string; run: () => void } & (
  | { kind: "game"; game: GameCard }
  | { kind: "person"; person: UserCard }
  | { kind: "text"; label: string; icon: LucideIcon }
);

/** Busca de tudo em um lugar só: jogos, páginas, empresas e pessoas, sempre pelo teclado. */
export function CommandPalette({ shortcuts, go, onClose }: { shortcuts: Shortcut[]; go: (path: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [recent] = useState(readRecent);
  // Pela chave, para a seleção não pular quando chegam mais resultados.
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  const { games, companies, people, done, error, stale } = useSearch(term, true);

  const plain = normalize(term);
  const pages = shortcuts.filter((s) => !plain || normalize(s.label).includes(plain));
  const groups: { title: string; items: Item[] }[] = [
    {
      title: term ? "Jogos" : "Abertos por último",
      items: (term ? games : recent).map((game) => ({
        key: `jogo-${game.id}`,
        kind: "game" as const,
        game,
        run: () => {
          remember(game);
          go(`/jogo/${game.slug}`);
        },
      })),
    },
    { title: "Ir para", items: pages.map((s) => ({ key: `ir-${s.label}`, kind: "text" as const, label: s.label, icon: s.icon, run: s.run })) },
    { title: "Pessoas", items: people.map((person) => ({ key: `pessoa-${person.id}`, kind: "person" as const, person, run: () => go(`/u/${person.username}`) })) },
    { title: "Empresas", items: companies.map((name) => ({ key: `empresa-${name}`, kind: "text" as const, label: name, icon: Building2, run: () => go(companyHref(name)) })) },
  ].filter((g) => g.items.length > 0);
  const items = groups.flatMap((g) => g.items);
  const active = items.findIndex((i) => i.key === activeKey);
  const idOf = (item: Item) => `paleta-${items.indexOf(item)}`;

  useEffect(() => {
    if (activeKey) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeKey]);

  const pick = (item: Item) => {
    item.run();
    onClose();
  };

  return (
    <D.Root open onOpenChange={(open) => !open && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <D.Content
          aria-describedby={undefined}
          data-palette
          // O menu de cada jogo abre fora da janela: mexer nele não pode fechá-la.
          onInteractOutside={(e) => {
            if (e.target instanceof Element && e.target.closest("[role=menu], [data-sonner-toaster]")) e.preventDefault();
          }}
          className="dialog fixed inset-x-0 top-[max(0.75rem,10dvh)] z-40 mx-auto flex max-h-[min(36rem,calc(100dvh-10dvh-1.5rem))] w-[min(40rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg bg-panel shadow-2xl"
        >
          <D.Title className="sr-only">Buscar</D.Title>
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search aria-hidden className="size-5 shrink-0 text-mute" />
            <input
              type="text"
              role="combobox"
              aria-expanded={items.length > 0}
              aria-controls="paleta"
              aria-activedescendant={active >= 0 ? `paleta-${active}` : undefined}
              aria-label="Buscar jogos, pessoas e páginas"
              autoComplete="off"
              autoFocus
              enterKeyHint="search"
              placeholder="Buscar jogos, pessoas, empresas…"
              maxLength={80}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveKey(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  if (!items.length) return;
                  const next = active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1);
                  setActiveKey(items[(next + items.length) % items.length].key);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (items[active]) pick(items[active]);
                  else if (term) {
                    go(`/jogos?q=${encodeURIComponent(query.trim())}`);
                    onClose();
                  }
                }
              }}
              className="h-13 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-mute"
            />
            <D.Close className="shrink-0 rounded border border-line px-1.5 text-xs text-mute hover:text-ink">
              Esc<span className="sr-only"> fecha a busca</span>
            </D.Close>
          </div>
          <div ref={list} id="paleta" role="listbox" aria-label="Resultados" className="min-h-0 flex-1 overflow-y-auto p-2">
            {groups.map((group) => (
              <div key={group.title} role="group" aria-label={group.title} className={stale && group.title === "Jogos" ? "opacity-60" : ""}>
                <p aria-hidden className="px-2 pt-2 pb-1 text-sm text-mute">{group.title}</p>
                <ul role="none">
                  {group.items.map((item) => {
                    const selected = item.key === activeKey;
                    const common = { id: idOf(item), active: selected, onPick: () => pick(item), onActive: () => setActiveKey(item.key) };
                    if (item.kind === "game") return <ActionRow key={item.key} game={item.game} {...common} />;
                    return (
                      <li
                        key={item.key}
                        id={common.id}
                        role="option"
                        aria-selected={selected}
                        onClick={common.onPick}
                        onPointerMove={common.onActive}
                        className={`flex cursor-pointer items-center gap-3 rounded px-2 py-2 text-ink ${selected ? "bg-raised" : ""}`}
                      >
                        {item.kind === "person" ? (
                          <>
                            <Avatar user={item.person} size={28} />
                            <span className="min-w-0 truncate">{item.person.name} <span className="text-sm text-mute">@{item.person.username}</span></span>
                          </>
                        ) : (
                          <>
                            <span className="flex w-7 justify-center"><item.icon className="size-4.5 text-mute" /></span>
                            <span className="min-w-0 truncate">{item.label}</span>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          <p role="status" className="border-t border-line px-4 py-2 text-sm text-mute">
            {!done
              ? games.length && !stale ? "Buscando mais…" : "Buscando…"
              : error
                ? "A busca de jogos não respondeu por completo. Tente de novo em instantes."
                : term.length >= 2 && !items.length
                  ? `Nada encontrado para “${query.trim()}”.`
                  : term.length >= 2
                    ? "Enter mostra todos os jogos."
                    : "Use as setas para escolher e Enter para abrir."}
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
