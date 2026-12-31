"use client";

import { ListChecks, Trash2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { formatHours, type GameCard, normalize, plural } from "@/lib/shared";
import { clearGames, removeGames, showGames } from "@/server/actions";
import type { ManagedGame } from "@/server/achievements";
import { Cover } from "./cover";
import { Dialog } from "./dialog";
import { report, useApp } from "./providers";
import { runSync } from "./steam";

/** Tira um jogo da conta, na lista de quem é dono dela. */
export function RemoveGame({ game }: { game: GameCard }) {
  const app = useApp();
  return (
    <button type="button" title="Remover da minha conta" aria-label={`Remover ${game.name} da minha conta`} onClick={() => void app.removeGame(game)} className="shrink-0 rounded p-1.5 text-mute hover:bg-raised hover:text-red">
      <X className="size-4" />
    </button>
  );
}

export function ManageGames({ className = "btn" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><ListChecks aria-hidden className="size-4" /> Gerenciar jogos</button>
      {open && <Dialog title="Gerenciar jogos" onClose={() => setOpen(false)}><Manager /></Dialog>}
    </>
  );
}

/** Esvazia a conta de uma vez, com as escolhas do que vai junto. */
export function ClearGames({ steam }: { steam: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-red" onClick={() => setOpen(true)}><Trash2 aria-hidden className="size-4" /> Limpar todos os jogos</button>
      {open && <Dialog title="Limpar todos os jogos?" onClose={() => setOpen(false)}><ClearForm steam={steam} onClose={() => setOpen(false)} /></Dialog>}
    </>
  );
}

function ClearForm({ steam, onClose }: { steam: boolean; onClose: () => void }) {
  const app = useApp();
  const [logs, setLogs] = useState(false);
  const [reimport, setReimport] = useState(false);
  const [pending, start] = useTransition();
  const option = "flex items-start gap-3 rounded-md border border-line p-3 text-[15px]";
  return (
    <div className="space-y-4">
      <p className="text-[15px]">
        Todos os jogos saem da sua conta, com status, notas, horas, datas, curtidas, conquistas, favoritos e banner. <strong className="text-ink">Não dá para desfazer.</strong> Suas listas e amigos continuam.
      </p>
      <label className={option}>
        <input type="checkbox" checked={logs} onChange={(e) => setLogs(e.target.checked)} className="mt-1 size-4 shrink-0 accent-(--c-green)" />
        <span><span className="block text-ink">Apagar também o diário e as reviews</span>Sem marcar, eles continuam no seu perfil.</span>
      </label>
      {steam && (
        <label className={option}>
          <input type="checkbox" checked={reimport} onChange={(e) => setReimport(e.target.checked)} className="mt-1 size-4 shrink-0 accent-(--c-green)" />
          <span><span className="block text-ink">Trazer os jogos da Steam de novo</span>Sem marcar, os que já foram importados ficam em Gerenciar jogos, na aba Escondidos.</span>
        </label>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" disabled={pending} onClick={onClose}>Cancelar</button>
        <button
          type="button"
          className="btn btn-red"
          disabled={pending}
          onClick={() =>
            start(async () => {
              if (!(await report(clearGames({ logs, reimport }), "Sua conta está sem jogos."))) return;
              await app.reload();
              onClose();
              if (reimport) void runSync().catch(() => {}).then(() => app.reload());
            })
          }
        >
          {pending ? "Limpando…" : "Limpar tudo"}
        </button>
      </div>
    </div>
  );
}

function Manager() {
  const [hidden, setHidden] = useState(false);
  const tab = (label: string, value: boolean) => (
    <button type="button" aria-pressed={hidden === value} onClick={() => setHidden(value)} className={`rounded-[3px] px-2.5 py-1 text-sm ${hidden === value ? "bg-control text-control-ink" : "hover:bg-raised hover:text-ink"}`}>{label}</button>
  );
  return (
    <div>
      <div className="mb-3 flex gap-1.5">{tab("Na conta", false)}{tab("Escondidos", true)}</div>
      <Picker key={String(hidden)} hidden={hidden} />
    </div>
  );
}

function Picker({ hidden }: { hidden: boolean }) {
  const app = useApp();
  const [games, setGames] = useState<ManagedGame[] | "loading" | "error">("loading");
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [query, setQuery] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/meus-jogos${hidden ? "?escondidos" : ""}`, { signal: abort.signal })
      .then(async (res) => setGames(res.ok ? (await res.json()).games : "error"))
      .catch(() => !abort.signal.aborted && setGames("error"));
    return () => abort.abort();
  }, [hidden]);

  if (games === "loading") return <p role="status" className="py-16 text-center text-mute">Carregando…</p>;
  if (games === "error") return <p className="py-16 text-center">Não foi possível carregar seus jogos. Feche e tente de novo.</p>;
  if (!games.length) {
    return <p className="py-12 text-center text-[15px]">{hidden ? "Nada escondido. Jogos da Steam que você remover aparecem aqui." : "Nenhum jogo na conta ainda."}</p>;
  }

  const term = normalize(query);
  const list = games.filter((g) => normalize(g.name).includes(term));
  const all = list.length > 0 && list.every((g) => chosen.has(g.id));
  const mark = (ids: number[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    setChosen(next);
  };
  const amount = plural(chosen.size, "jogo", "jogos");

  const apply = async () => {
    const ids = [...chosen];
    if (!hidden) {
      const sure = await app.confirm({
        title: `Remover ${amount}?`,
        description: "Saem da sua conta com notas, horas, datas e conquistas, e a Steam não traz de volta. Reviews e registros do diário continuam.",
        action: "Remover",
      });
      if (!sure) return;
    }
    start(async () => {
      const ok = await report(hidden ? showGames(ids) : removeGames(ids), hidden ? `De volta à conta: ${amount}.` : `Fora da conta: ${amount}.`);
      if (!ok) return;
      setGames(games.filter((g) => !chosen.has(g.id)));
      setChosen(new Set());
      await app.reload();
      if (hidden) void runSync().catch(() => {});
    });
  };

  return (
    <>
      <input type="search" aria-label="Filtrar jogos" placeholder="Filtrar pelo nome" value={query} onChange={(e) => setQuery(e.target.value)} className="field" />
      <label className="mt-3 flex items-center gap-3 border-b border-line px-1 pb-2 text-sm">
        <input type="checkbox" checked={all} disabled={!list.length} onChange={(e) => mark(list.map((g) => g.id), e.target.checked)} className="size-4 accent-(--c-green)" />
        Selecionar {term ? "os encontrados" : "todos"} ({list.length})
      </label>
      <ul className="h-[45dvh] overflow-y-auto">
        {list.map((g) => (
          <li key={g.id} className="[contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]">
            <label className="flex cursor-pointer items-center gap-3 rounded px-1 py-1.5 hover:bg-raised">
              <input type="checkbox" checked={chosen.has(g.id)} onChange={(e) => mark([g.id], e.target.checked)} className="size-4 shrink-0 accent-(--c-green)" />
              <span className="w-7 shrink-0"><Cover game={{ ...g, slug: "", releaseDate: null, platforms: [] }} sizes="32px" /></span>
              <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{g.name}</span>
              <span className="shrink-0 text-sm text-mute">{g.private ? "privado na Steam" : !!g.hours && formatHours(g.hours)}</span>
            </label>
          </li>
        ))}
        {!list.length && <li className="py-8 text-center text-[15px]">Nenhum jogo com “{query.trim()}”.</li>}
      </ul>
      <div className="mt-4 flex justify-end">
        <button type="button" disabled={pending || !chosen.size} onClick={() => void apply()} className={`btn ${hidden ? "btn-green" : "btn-red"}`}>
          {pending ? "Salvando…" : `${hidden ? "Mostrar de novo" : "Remover"}${chosen.size ? ` ${amount}` : ""}`}
        </button>
      </div>
    </>
  );
}
