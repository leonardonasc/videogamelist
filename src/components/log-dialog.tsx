"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { type GameCard, STATUS, STATUSES, type StatusKey, today, year } from "@/lib/shared";
import { saveLog } from "@/server/actions";
import { Dialog } from "./dialog";
import { Cover } from "./cover";
import { PlatformOptions } from "./platform";
import { report, useApp } from "./providers";
import { StarInput } from "./star-input";

export type LogDraft = {
  id: number;
  playedOn: string | null;
  rating: number | null;
  liked: boolean;
  replay: boolean;
  spoilers: boolean;
  body: string | null;
};

/** Registro no diário, com review opcional. */
export function LogDialog({ game, draft, onClose }: { game: GameCard; draft?: LogDraft; onClose: () => void }) {
  const { entryOf, reload } = useApp();
  const current = entryOf(game.id);
  const [rating, setRating] = useState(draft ? draft.rating : current.rating);
  const [liked, setLiked] = useState(draft ? draft.liked : current.liked);
  const [dated, setDated] = useState(draft ? !!draft.playedOn : true);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    const ok = await report(
      saveLog({
        id: draft?.id,
        gameId: game.id,
        playedOn: dated ? String(form.get("playedOn")) || null : null,
        rating,
        liked,
        replay: form.has("replay"),
        spoilers: form.has("spoilers"),
        body: String(form.get("body") ?? ""),
        status: draft ? undefined : (String(form.get("status")) as StatusKey),
        platform: draft ? undefined : String(form.get("platform") ?? ""),
      }),
      draft ? "Registro atualizado." : `${game.name} registrado.`,
    );
    setSaving(false);
    if (ok) {
      void reload();
      onClose();
    }
  }

  return (
    <Dialog title={draft ? "Editar registro" : "Registrar jogo"} onClose={onClose}>
      <form onSubmit={submit} className="flex gap-5">
        <div className="hidden w-32 shrink-0 sm:block">
          <Cover game={game} />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <p className="font-serif text-2xl leading-tight font-bold text-ink">
            {game.name} <span className="font-sans text-base font-normal text-mute">{year(game.releaseDate)}</span>
          </p>
          <div className="flex min-h-9 flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={dated} onChange={(e) => setDated(e.target.checked)} className="size-4 accent-[#00812f]" />
              Joguei em
            </label>
            {dated && (
              <input
                type="date"
                name="playedOn"
                aria-label="Data em que jogou"
                required
                defaultValue={draft?.playedOn ?? today()}
                className="field w-auto py-1"
              />
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" name="replay" defaultChecked={draft?.replay} className="size-4 accent-[#00812f]" />
              Já tinha jogado antes
            </label>
          </div>
          <div>
            <label htmlFor="log-body" className="label">Review (opcional)</label>
            <textarea id="log-body" name="body" rows={6} maxLength={20000} defaultValue={draft?.body ?? ""} className="field" />
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" name="spoilers" defaultChecked={draft?.spoilers} className="size-4 accent-[#00812f]" />
              Contém spoilers
            </label>
          </div>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
            <div>
              <span className="label">Nota</span>
              <StarInput value={rating} onChange={setRating} />
            </div>
            <div>
              <span className="label">Curtir</span>
              <button type="button" aria-pressed={liked} aria-label="Curtir" onClick={() => setLiked(!liked)} className="block">
                <Heart className={`size-7 ${liked ? "fill-orange text-orange" : "fill-control text-control"}`} />
              </button>
            </div>
            {!draft && (
              <div>
                <label htmlFor="log-platform" className="label">Plataforma</label>
                <select id="log-platform" name="platform" defaultValue={current.platform ?? ""} className="field w-44 py-1.5">
                  <option value="">Não informar</option>
                  <PlatformOptions game={game.platforms} current={current.platform} />
                </select>
              </div>
            )}
            {!draft && (
              <div>
                <label htmlFor="log-status" className="label">Status</label>
                <select
                  id="log-status"
                  name="status"
                  defaultValue={current.status && current.status !== "backlog" ? current.status : "completed"}
                  className="field w-auto py-1.5"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{STATUS[s].label}</option>
                  ))}
                </select>
              </div>
            )}
            <button type="submit" disabled={saving} className="btn btn-green ml-auto self-end">
              {saving ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
