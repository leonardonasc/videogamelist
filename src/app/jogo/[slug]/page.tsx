import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Cover } from "@/components/cover";
import { GamePanel } from "@/components/game-panel";
import { ListCard } from "@/components/list-card";
import { ReviewCard } from "@/components/review";
import { Histogram, Stars, StatusLabel } from "@/components/stars";
import { Backdrop, Empty, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { formatDay, plural, STATUS, STATUSES, year } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getGame } from "@/server/games";
import { getFriendIds, getFriendsOnGame, getGameStats, getLists, getReviews } from "@/server/queries";

export async function generateMetadata({ params }: PageProps<"/jogo/[slug]">): Promise<Metadata> {
  const game = await getGame((await params).slug);
  if (!game) return { title: "Jogo não encontrado" };
  return {
    title: [game.name, year(game.releaseDate) && `(${year(game.releaseDate)})`].filter(Boolean).join(" "),
    description: game.summary ?? undefined,
    openGraph: game.backdropUrl ? { images: [game.backdropUrl] } : undefined,
  };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-1.5">
      <dt className="w-28 shrink-0 text-mute">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

export default async function GamePage({ params }: PageProps<"/jogo/[slug]">) {
  const [viewer, { slug }] = await Promise.all([getViewer(), params]);
  const game = await getGame(slug);
  if (!game) notFound();

  const friendIds = viewer ? await getFriendIds(viewer.id) : [];
  const [stats, friends, friendReviews, popular, recent, lists] = await Promise.all([
    getGameStats(game.id),
    getFriendsOnGame(friendIds, game.id),
    getReviews({ gameId: game.id, userIds: friendIds, withBody: true, viewerId: viewer?.id, limit: 3 }),
    getReviews({ gameId: game.id, withBody: true, popular: true, viewerId: viewer?.id, limit: 5 }),
    getReviews({ gameId: game.id, withBody: true, viewerId: viewer?.id, limit: 10 }),
    getLists({ gameId: game.id, viewerId: viewer?.id, popular: true, limit: 3 }),
  ]);
  const shown = new Set(popular.map((r) => r.id));
  const others = recent.filter((r) => !shown.has(r.id));
  const card = { id: game.id, slug: game.slug, name: game.name, coverUrl: game.coverUrl, releaseDate: game.releaseDate };

  return (
    <>
      <Backdrop url={game.backdropUrl} />
      <div className={`wrap relative ${game.backdropUrl ? "pt-44 sm:pt-80" : "pt-8"}`}>
        <div className="grid gap-x-9 gap-y-6 md:grid-cols-[210px_minmax(0,1fr)_230px]">
          <div className="hidden md:block">
            <div className="sticky top-6">
              <Cover game={card} eager />
              <ul className="mt-3 space-y-1 text-sm">
                {STATUSES.filter((s) => stats.byStatus[s] > 0).map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <span className="size-2 rounded-full" style={{ background: STATUS[s].color }} />
                    {STATUS[s].label}
                    <span className="ml-auto text-ink tabular-nums">{stats.byStatus[s].toLocaleString("pt-BR")}</span>
                  </li>
                ))}
              </ul>
              {(stats.likes > 0 || stats.lists > 0) && (
                <p className="mt-2 text-sm text-mute">
                  {plural(stats.likes, "curtida", "curtidas")} · em {plural(stats.lists, "lista", "listas")}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex gap-4">
              <div className="w-24 shrink-0 md:hidden"><Cover game={card} eager /></div>
              <div className="min-w-0">
                <h1 className="font-serif text-3xl leading-tight font-bold text-balance break-words text-ink sm:text-4xl">{game.name}</h1>
                <p className="mt-1.5 text-[15px]">
                  {year(game.releaseDate) && <span className="mr-2">{year(game.releaseDate)}</span>}
                  {game.developers.length > 0 && <>por <span className="text-ink">{game.developers.slice(0, 2).join(", ")}</span></>}
                </p>
              </div>
            </div>
            {game.summary && <p className="prose-text mt-5">{game.summary}</p>}
            <dl className="mt-5 border-t border-line pt-3 text-[15px]">
              {game.genres.length > 0 && <Fact label="Gêneros">{game.genres.join(", ")}</Fact>}
              {game.platforms.length > 0 && <Fact label="Plataformas">{game.platforms.join(", ")}</Fact>}
              {game.publishers.length > 0 && <Fact label="Publicação">{game.publishers.slice(0, 3).join(", ")}</Fact>}
              {game.releaseDate && <Fact label="Lançamento">{formatDay(game.releaseDate, { dateStyle: "long" })}</Fact>}
              {game.externalScore !== null && (
                <Fact label={game.source === "igdb" ? "Nota no IGDB" : "Na Steam"}>
                  {game.source === "igdb" ? `${game.externalScore} de 100` : `${game.externalScore}% de análises positivas`}
                </Fact>
              )}
            </dl>
          </div>

          <div className="space-y-6">
            <GamePanel game={card} />
            <div>
              <h2 className="mb-3 border-b border-line pb-1.5 text-[15px] font-semibold text-ink">Notas</h2>
              <Histogram {...stats.ratings} />
            </div>
          </div>
        </div>

        {game.screenshots.length > 0 && (
          <Section title="Imagens">
            <ul className="flex snap-x gap-2.5 overflow-x-auto pb-2">
              {game.screenshots.map((src, i) => (
                <li key={src} className="w-72 shrink-0 snap-start">
                  <a href={src} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- servida pelo CDN da API de jogos */}
                    <img src={src} alt={`Imagem ${i + 1} de ${game.name}`} loading="lazy" className="aspect-video w-full rounded-[4px] object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {friends.length > 0 && (
          <Section title="Amigos com este jogo">
            <ul className="flex flex-wrap gap-x-6 gap-y-3">
              {friends.map((f) => (
                <li key={f.user.id} className="flex items-center gap-2.5">
                  <UserLink user={f.user} className="shrink-0"><Avatar user={f.user} size={36} /></UserLink>
                  <div className="leading-tight">
                    <UserLink user={f.user} /> <Stars rating={f.rating} />
                    <div><StatusLabel status={f.status} /></div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {friendReviews.length > 0 && (
          <Section title="Reviews dos amigos">{friendReviews.map((r) => <ReviewCard key={r.id} review={r} showGame={false} />)}</Section>
        )}
        <Section title="Reviews populares">
          {popular.length ? popular.map((r) => <ReviewCard key={r.id} review={r} showGame={false} />) : <Empty>Ninguém escreveu sobre este jogo ainda.</Empty>}
        </Section>
        {others.length > 0 && (
          <Section title="Reviews recentes">{others.map((r) => <ReviewCard key={r.id} review={r} showGame={false} />)}</Section>
        )}
        {lists.length > 0 && (
          <Section title="Listas com este jogo">
            <div className="grid gap-6 sm:grid-cols-3">{lists.map((l) => <ListCard key={l.id} list={l} />)}</div>
          </Section>
        )}
        {!viewer && (
          <p className="mt-10 text-center"><Link href="/cadastro" className="btn btn-green">Criar conta para registrar este jogo</Link></p>
        )}
      </div>
    </>
  );
}
