import Link from "next/link";
import { Suspense } from "react";
import { type GameCard, year } from "@/lib/shared";
import { Cover } from "./cover";
import { GameNumbers } from "./game-numbers";

/** Cabeçalho compacto das abas de um jogo. */
export function GameHeading({ game, steamAppId }: { game: GameCard; steamAppId: number | null }) {
  return (
    <div className="flex items-center gap-4">
      <Link href={`/jogo/${game.slug}`} className="w-20 shrink-0 self-start"><Cover game={game} eager sizes="80px" /></Link>
      <div className="min-w-0">
        <h1 className="font-serif text-2xl leading-tight font-bold text-balance break-words text-ink sm:text-3xl">
          {game.name} <span className="font-sans text-base font-normal text-mute">{year(game.releaseDate)}</span>
        </h1>
        <div className="mt-2.5"><Suspense fallback={<div className="h-13" />}><GameNumbers gameId={game.id} steamAppId={steamAppId} /></Suspense></div>
      </div>
    </div>
  );
}
