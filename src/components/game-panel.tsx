"use client";

import { Heart, ListPlus, PenLine, Plus, SlidersHorizontal, Trash2, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatHours, type GameCard, STATUS, STATUSES } from "@/lib/shared";
import { MenuButton } from "./menu";
import { PlatformSelect } from "./platform";
import { useApp } from "./providers";
import { StarInput } from "./star-input";

const row = "flex w-full items-center gap-2.5 border-t border-line px-4.5 py-2.5 text-left text-[15px] hover:text-ink";

/** Painel de ações na página do jogo. */
export function GamePanel({ game }: { game: GameCard }) {
  const app = useApp();
  const router = useRouter();
  if (!app.viewer) {
    return (
      <div className="rounded-md bg-panel p-4 text-center text-[15px]">
        <Link href={`/entrar?voltar=/jogo/${game.slug}`} className="link font-semibold underline underline-offset-2">Entre</Link>{" "}
        para marcar o jogo, dar nota ou escrever uma review.
      </div>
    );
  }
  const entry = app.entryOf(game.id);
  const favorite = app.library?.favorites.includes(game.id) ?? false;
  return (
    <div className="overflow-hidden rounded-md bg-panel" aria-busy={!app.library}>
      <div role="group" aria-label="Status" className="space-y-0.5 p-2">
        {STATUSES.map((s) => {
          const active = entry.status === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={active}
              disabled={!app.library}
              onClick={() => void app.updateEntry(game.id, { status: active ? null : s })}
              className={`flex w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-[15px] ${active ? "bg-raised font-semibold text-ink" : "hover:bg-raised hover:text-ink"}`}
            >
              <span
                className="mx-[3px] size-2.5 rounded-full border-2"
                style={{ borderColor: STATUS[s].color, background: active ? STATUS[s].color : "transparent" }}
              />
              {STATUS[s].label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 border-t border-line text-sm">
        <button
          type="button"
          aria-pressed={entry.liked}
          disabled={!app.library}
          onClick={() => void app.updateEntry(game.id, { liked: !entry.liked })}
          className="flex flex-col items-center gap-1 py-2.5 hover:text-ink"
        >
          <Heart className={`size-6 ${entry.liked ? "fill-heart text-heart" : ""}`} />
          {entry.liked ? "Curtido" : "Curtir"}
        </button>
        <button
          type="button"
          aria-pressed={favorite}
          disabled={!app.library}
          onClick={() => void app.toggleFavorite(game)}
          className="flex flex-col items-center gap-1 border-l border-line py-2.5 hover:text-ink"
        >
          <Trophy className={`size-6 ${favorite ? "fill-accent text-accent" : ""}`} />
          {favorite ? "Favorito" : "Favoritar"}
        </button>
      </div>
      <div className="flex flex-col items-center border-t border-line py-2.5">
        <span className="mb-0.5 text-sm">{entry.rating ? "Sua nota" : "Dar nota"}</span>
        <StarInput value={entry.rating} onChange={(rating) => void app.updateEntry(game.id, { rating })} size={32} />
      </div>
      <div className="flex items-center gap-2 border-t border-line px-4.5 py-2 text-sm">
        <span className="shrink-0">Joguei no</span>
        <PlatformSelect
          game={game}
          empty="Escolher…"
          label="Plataforma em que joguei"
          current={entry.platform}
          value={entry.platform ?? ""}
          disabled={!app.library}
          onChange={(platform) => void app.updateEntry(game.id, { platform: platform || null }, platform ? "Plataforma salva." : "Plataforma removida.")}
          className="min-w-0 flex-1 px-2! py-1! text-sm!"
        />
      </div>
      {!!entry.hours && (
        <p className="flex justify-between border-t border-line px-4.5 py-2.5 text-sm">
          Tempo de jogo <span className="font-semibold text-ink tabular-nums">{formatHours(entry.hours)}</span>
        </p>
      )}
      <button type="button" className={row} onClick={() => app.openLog(game)}>
        <PenLine className="size-4" /> Escrever review
      </button>
      <button type="button" className={row} onClick={() => app.openEntry(game)}>
        <SlidersHorizontal className="size-4" /> Horas, datas e notas
      </button>
      <MenuButton
        label="Adicionar à lista"
        className={row}
        entries={[
          { label: "Nova lista…", icon: Plus, onSelect: () => router.push(`/listas/nova?jogo=${game.slug}`) },
          ...(app.library?.lists.length ? (["separator"] as const) : []),
          ...(app.library?.lists ?? []).map((list) => ({ label: list.title, onSelect: () => void app.addGameToList(game, list) })),
        ]}
      >
        <ListPlus className="size-4" /> Adicionar à lista
      </MenuButton>
      {!!(entry.status || entry.rating || entry.hours) && (
        <button type="button" className={`${row} hover:text-red!`} onClick={() => void app.removeGame(game)}>
          <Trash2 className="size-4" /> Remover da minha conta
        </button>
      )}
    </div>
  );
}
