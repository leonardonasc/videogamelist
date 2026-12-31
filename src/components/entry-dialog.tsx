"use client";

import { useEffect, useState } from "react";
import { type GameCard, STATUS, STATUSES, type StatusKey, today } from "@/lib/shared";
import { setEntry } from "@/server/actions";
import type { getEntry } from "@/server/queries";
import { Cover } from "./cover";
import { Dialog } from "./dialog";
import { PlatformOptions } from "./platform";
import { report, useApp } from "./providers";
import { StarInput } from "./star-input";

type Entry = Awaited<ReturnType<typeof getEntry>>;

/** Editor completo do jogo na conta: progresso, horas, plataforma, datas e notas pessoais. */
export function EntryDialog({ game, onClose }: { game: GameCard; onClose: () => void }) {
  const [entry, setEntryData] = useState<Entry | "loading" | "error">("loading");

  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/entry/${game.id}`, { signal: abort.signal })
      .then(async (res) => setEntryData(res.ok ? await res.json() : "error"))
      .catch(() => !abort.signal.aborted && setEntryData("error"));
    return () => abort.abort();
  }, [game.id]);

  return (
    <Dialog title={game.name} onClose={onClose}>
      {entry === "loading" ? (
        <p className="py-16 text-center text-mute" role="status">Carregando…</p>
      ) : entry === "error" ? (
        <p className="py-16 text-center">Não foi possível carregar este jogo. Feche e tente de novo.</p>
      ) : (
        <EntryForm game={game} entry={entry} onClose={onClose} />
      )}
    </Dialog>
  );
}

function EntryForm({ game, entry, onClose }: { game: GameCard; entry: Entry; onClose: () => void }) {
  const { reload } = useApp();
  const [rating, setRating] = useState(entry?.rating ?? null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    setSaving(true);
    const ok = await report(
      setEntry({
        gameId: game.id,
        status: (text("status") || null) as StatusKey | null,
        rating,
        hours: text("hours") ? Number(text("hours")) : null,
        platform: text("platform"),
        startedAt: text("startedAt") || null,
        finishedAt: text("finishedAt") || null,
        notes: text("notes"),
      }),
      "Alterações salvas.",
    );
    setSaving(false);
    if (ok) {
      void reload();
      onClose();
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-5">
      <div className="hidden w-32 shrink-0 sm:block">
        <Cover game={game} />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-4">
        <div>
          <label htmlFor="e-status" className="label">Status</label>
          <select id="e-status" name="status" defaultValue={entry?.status ?? ""} className="field">
            <option value="">Nenhum</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS[s].label}</option>
            ))}
          </select>
        </div>
        <div>
          <span className="label">Nota</span>
          <StarInput value={rating} onChange={setRating} />
        </div>
        <div>
          <label htmlFor="e-hours" className="label">Horas jogadas</label>
          <input id="e-hours" name="hours" type="number" min={0} max={100000} step="0.1" defaultValue={entry?.hours ?? ""} className="field" />
        </div>
        <div>
          <label htmlFor="e-platform" className="label">Plataforma</label>
          <select id="e-platform" name="platform" defaultValue={entry?.platform ?? ""} className="field">
            <option value="">Não informar</option>
            <PlatformOptions game={game.platforms} current={entry?.platform} />
          </select>
        </div>
        <div>
          <label htmlFor="e-start" className="label">Começou em</label>
          <input id="e-start" name="startedAt" type="date" max={today()} defaultValue={entry?.startedAt ?? ""} className="field" />
        </div>
        <div>
          <label htmlFor="e-end" className="label">Terminou em</label>
          <input id="e-end" name="finishedAt" type="date" max={today()} defaultValue={entry?.finishedAt ?? ""} className="field" />
        </div>
        <div className="col-span-2">
          <label htmlFor="e-notes" className="label">Notas pessoais (só você vê)</label>
          <textarea id="e-notes" name="notes" rows={3} maxLength={2000} defaultValue={entry?.notes ?? ""} className="field" />
        </div>
        <button type="submit" disabled={saving} className="btn btn-green col-span-2 justify-self-end">
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}
