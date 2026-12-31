import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode, Suspense } from "react";
import { AchievementList, AchievementRow, Progress } from "@/components/achievements";
import { Cover } from "@/components/cover";
import { GameNumbers } from "@/components/game-numbers";
import { GamePanel } from "@/components/game-panel";
import { ListCard } from "@/components/list-card";
import { ReviewCard } from "@/components/review";
import { Histogram, Stars, StatusLabel } from "@/components/stars";
import { Empty, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { companyHref, formatDay, formatHours, plural, STATUS, STATUSES, year } from "@/lib/shared";
import { getProgress } from "@/server/achievements";
import { getViewer } from "@/server/auth";
import { getGame, getWikiSummary, toCard } from "@/server/games";
import { getFriendIds, getFriendsOnGame, getGameStats, getLists, getReviews } from "@/server/queries";
import { getAchievements } from "@/server/steam";

export async function generateMetadata({ params }: PageProps<"/jogo/[slug]">): Promise<Metadata> {
  const game = await getGame((await params).slug);
  if (!game) return { title: "Jogo não encontrado" };
  return {
    title: [game.name, year(game.releaseDate) && `(${year(game.releaseDate)})`].filter(Boolean).join(" "),
    description: game.summary ?? undefined,
    openGraph: game.backdropUrl ? { images: [game.backdropUrl] } : undefined,
  };
}

/** O Wikidata usa 1º de janeiro quando só o ano é conhecido. */
const releaseLabel = ({ source, releaseDate }: { source: string; releaseDate: string }) =>
  source === "wikidata" && releaseDate.endsWith("-01-01") ? releaseDate.slice(0, 4) : formatDay(releaseDate, { dateStyle: "long" });

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-1.5">
      <dt className="w-28 shrink-0 text-mute">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

/** "Insomniac Games, Nixxes Software", cada uma com link para a própria página. */
function CompanyLinks({ names }: { names: string[] }) {
  return names.map((name, i) => (
    <Fragment key={name}>
      {i > 0 && ", "}
      <Link href={companyHref(name)} className="text-ink underline decoration-control underline-offset-4 hover:text-accent">{name}</Link>
    </Fragment>
  ));
}

async function WikiSummary(props: { gameId: number; externalId: number }) {
  const summary = await getWikiSummary(props.gameId, props.externalId);
  return summary && <p className="prose-text mt-5">{summary}</p>;
}

/** As conquistas logo na página: as próximas de quem acompanha pela Steam, ou as primeiras que todo mundo pega. */
async function Achievements({ gameId, slug }: { gameId: number; slug: string }) {
  const [all, viewer] = await Promise.all([getAchievements(gameId), getViewer()]);
  if (!all.length) return null;
  const progress = viewer && (await getProgress(viewer.id, gameId));
  const missing = progress ? all.filter((a) => !progress.unlocks.has(a.key)) : [];
  const shown = (missing.length ? missing : [...all]).sort((a, b) => b.percent - a.percent || a.position - b.position).slice(0, 5);
  const href = `/jogo/${slug}/conquistas`;
  return (
    <Section title={missing.length ? "Suas próximas conquistas" : "Conquistas"} href={href} more={`Ver todas as ${all.length}`}>
      {progress && <div className="mb-4"><Progress done={progress.unlocks.size} total={all.length} label={`Você tem ${progress.unlocks.size} de ${all.length}`} /></div>}
      <AchievementList>
        {shown.map((a) => <AchievementRow key={a.key} achievement={a} unlockedAt={progress?.unlocks.get(a.key)} track={!!progress} />)}
      </AchievementList>
      {all.length > shown.length && <p className="mt-4 text-center"><Link href={href} className="btn">Ver todas as {all.length} conquistas</Link></p>}
    </Section>
  );
}

/** O que depende de quem está vendo: chega depois, sem segurar o resto da página. */
async function Community({ gameId }: { gameId: number }) {
  const viewer = await getViewer();
  const friendIds = viewer ? await getFriendIds(viewer.id) : [];
  const [friends, friendReviews, popular, recent, lists] = await Promise.all([
    getFriendsOnGame(friendIds, gameId),
    getReviews({ gameId, userIds: friendIds, withBody: true, viewerId: viewer?.id, limit: 3 }),
    getReviews({ gameId, withBody: true, popular: true, viewerId: viewer?.id, limit: 5 }),
    getReviews({ gameId, withBody: true, viewerId: viewer?.id, limit: 10 }),
    getLists({ gameId, viewerId: viewer?.id, popular: true, limit: 3 }),
  ]);
  const shown = new Set(popular.map((r) => r.id));
  const others = recent.filter((r) => !shown.has(r.id));
  return (
    <>
      {friends.length > 0 && (
        <Section title="Amigos com este jogo">
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {friends.map((f) => (
              <li key={f.user.id} className="flex items-center gap-2.5">
                <UserLink user={f.user} className="shrink-0"><Avatar user={f.user} size={36} /></UserLink>
                <div className="leading-tight">
                  <UserLink user={f.user} /> <Stars rating={f.rating} />
                  <div>{f.status ? <StatusLabel status={f.status} /> : !!f.hours && <span className="text-sm">{formatHours(f.hours)}</span>}</div>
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
    </>
  );
}

export default async function GamePage({ params }: PageProps<"/jogo/[slug]">) {
  const game = await getGame((await params).slug);
  if (!game) notFound();
  const stats = await getGameStats(game.id);
  const card = toCard(game);

  return (
    <>
      <div className="grid gap-x-9 gap-y-6 md:grid-cols-[210px_minmax(0,1fr)_230px]">
        <div className="hidden md:block">
          <div className="sticky top-6">
            <Cover game={card} eager sizes="210px" />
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
                {game.developers.length > 0 && <>por <CompanyLinks names={game.developers.slice(0, 3)} /></>}
              </p>
            </div>
          </div>
          <div className="mt-4"><Suspense fallback={<div className="h-13" />}><GameNumbers gameId={game.id} steamAppId={game.steamAppId} /></Suspense></div>
          {game.summary ? (
            <p className="prose-text mt-5">{game.summary}</p>
          ) : (
            game.source === "wikidata" && <Suspense fallback={<div className="mt-5 h-24 animate-pulse rounded bg-raised motion-reduce:animate-none" />}><WikiSummary gameId={game.id} externalId={game.externalId} /></Suspense>
          )}
          <dl className="mt-5 border-t border-line pt-3 text-[15px]">
            {game.genres.length > 0 && <Fact label="Gêneros">{game.genres.join(", ")}</Fact>}
            {game.platforms.length > 0 && <Fact label="Plataformas">{game.platforms.join(", ")}</Fact>}
            {game.publishers.length > 0 && <Fact label="Publicação"><CompanyLinks names={game.publishers.slice(0, 4)} /></Fact>}
            {game.releaseDate && <Fact label="Lançamento">{releaseLabel({ source: game.source, releaseDate: game.releaseDate })}</Fact>}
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
                  <Image src={src} alt={`Imagem ${i + 1} de ${game.name}`} width={288} height={162} className="aspect-video w-full rounded-[4px] object-cover" />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {game.steamAppId && (
        <Suspense fallback={<div role="status" aria-label="Carregando" className="mt-10 h-64 animate-pulse rounded-md bg-raised motion-reduce:animate-none" />}>
          <Achievements gameId={game.id} slug={game.slug} />
        </Suspense>
      )}

      <Suspense fallback={<div role="status" aria-label="Carregando" className="mt-10 h-40 animate-pulse rounded-md bg-raised motion-reduce:animate-none" />}>
        <Community gameId={game.id} />
      </Suspense>
    </>
  );
}
