import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameHeading } from "@/components/game-heading";
import { Stars, StatusLabel } from "@/components/stars";
import { Empty } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { formatHours } from "@/lib/shared";
import { getRanking } from "@/server/achievements";
import { getViewer } from "@/server/auth";
import { getGame, toCard } from "@/server/games";

export async function generateMetadata({ params }: PageProps<"/jogo/[slug]/ranking">): Promise<Metadata> {
  const game = await getGame((await params).slug);
  return { title: game ? `Ranking de ${game.name}` : "Jogo não encontrado" };
}

export default async function RankingPage({ params }: PageProps<"/jogo/[slug]/ranking">) {
  const [{ slug }, viewer] = await Promise.all([params, getViewer()]);
  const game = await getGame(slug);
  if (!game) notFound();
  const rows = await getRanking(game.id);
  return (
    <>
      <GameHeading game={toCard(game)} steamAppId={game.steamAppId} />
      <p className="mt-6 text-[15px]">{game.steamAppId ? "Quem foi mais longe: conquistas primeiro, horas para desempatar." : "Quem passou mais horas no jogo."}</p>
      {rows.length ? (
        <ol className="mt-3 border-t border-line">
          {rows.map((r, i) => (
            <li key={r.user.id} className={`flex items-center gap-3 border-b border-line px-2 py-2.5 sm:gap-4 ${r.user.id === viewer?.id ? "bg-raised/60" : ""}`}>
              <span className={`w-8 text-center font-serif text-2xl font-bold tabular-nums ${i < 3 ? "text-accent" : "text-mute"}`}>{i + 1}</span>
              <UserLink user={r.user} className="shrink-0"><Avatar user={r.user} size={36} /></UserLink>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate"><UserLink user={r.user} /> <Stars rating={r.rating} /></p>
                <StatusLabel status={r.status} />
              </div>
              <div className="shrink-0 text-right text-sm tabular-nums">
                {!!r.total && <p className={r.unlocked === r.total ? "text-orange" : "text-ink"}>{r.unlocked} de {r.total} conquistas</p>}
                {!!r.hours && <p>{formatHours(r.hours)}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-8"><Empty>Ninguém registrou horas neste jogo ainda.</Empty></div>
      )}
    </>
  );
}
