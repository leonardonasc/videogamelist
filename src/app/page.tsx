import Link from "next/link";
import { Suspense } from "react";
import { Feed } from "@/components/feed";
import { ListCard } from "@/components/list-card";
import { Poster } from "@/components/poster";
import { ReviewCard } from "@/components/review";
import { LikedMark, Stars } from "@/components/stars";
import { Backdrop, Empty, first, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { type GameCard, STATUS } from "@/lib/shared";
import { getViewer, type Viewer } from "@/server/auth";
import { browseGames, getGame } from "@/server/games";
import { getFeed, getFriendIds, getFriendsLatest, getLibrary, getLists, getPopularReviews, getTrending } from "@/server/queries";

export default async function Home({ searchParams }: PageProps<"/">) {
  const viewer = await getViewer();
  if (!viewer) return <Landing />;
  const before = Number(first((await searchParams).antes));
  return <FriendsHome viewer={viewer} before={Number.isInteger(before) && before > 0 ? before : undefined} />;
}

/** Em alta aqui; enquanto houver pouca atividade, completa com os populares da API. */
async function popularGames(limit: number): Promise<GameCard[]> {
  const trending = await getTrending(limit);
  if (trending.length >= limit) return trending;
  const { games } = await browseGames({ sort: "populares", page: 1 }, 24);
  const seen = new Set(trending.map((g) => g.id));
  return [...trending, ...games.filter((g) => !seen.has(g.id))].slice(0, limit);
}

async function PopularPosters() {
  const popular = await popularGames(6);
  return popular.map((game) => <Poster key={game.id} game={game} />);
}

async function PopularReviews({ viewerId }: { viewerId: string }) {
  const reviews = await getPopularReviews(3, viewerId);
  if (!reviews.length) return null;
  return <Section title="Reviews populares">{reviews.map((r) => <ReviewCard key={r.id} review={r} />)}</Section>;
}

async function FriendsHome({ viewer, before }: { viewer: Viewer; before?: number }) {
  const friendIds = await getFriendIds(viewer.id);
  const limit = 25;
  const [feed, latest, playing] = await Promise.all([
    getFeed({ userIds: [...friendIds, viewer.id], viewerId: viewer.id }, limit + 1, before),
    getFriendsLatest(friendIds, 6),
    getLibrary(viewer.id, { status: "playing", limit: 6 }),
  ]);
  // Uma amizade entre duas pessoas do feed gera uma atividade para cada; mostra só a primeira.
  const pairs = new Set<string>();
  const page = feed.slice(0, limit);
  const items = page.filter((item) => {
    if (item.type !== "friend" || !item.other) return true;
    const pair = [item.user.id, item.other.id].sort().join();
    return !pairs.has(pair) && pairs.add(pair);
  });

  return (
    <div className="wrap">
      <h1 className="pt-10 text-center font-serif text-2xl text-balance text-ink sm:text-3xl">
        Olá, <Link href={`/u/${viewer.username}`} className="underline decoration-control underline-offset-4 hover:text-blue">{viewer.name}</Link>.{" "}
        {friendIds.length ? "Veja o que seus amigos andam jogando." : "Que tal chamar uns amigos?"}
      </h1>

      <Section title="Novidades dos amigos" href={`/u/${viewer.username}/amigos`} more="Amigos">
        {latest.length ? (
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {latest.map((item) => (
              <li key={`${item.user.id}-${item.game.id}`} className="overflow-hidden rounded-[4px] bg-panel">
                <Poster game={item.game} platinum={item.platinum} owner={{ id: item.user.id, status: item.status }} eager />
                <div className="px-2 py-1.5 text-sm">
                  <UserLink user={item.user} className="link flex items-center gap-1.5 font-semibold">
                    <Avatar user={item.user} size={18} /> <span className="truncate">{item.user.name}</span>
                  </UserLink>
                  <p className="mt-0.5 flex items-center justify-between gap-2">
                    {item.rating ? <Stars rating={item.rating} /> : <span className="truncate">{item.status && STATUS[item.status].label}</span>} <LikedMark liked={item.liked} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            {friendIds.length ? "Seus amigos ainda não registraram nenhum jogo." : "Os jogos dos seus amigos aparecem aqui."}
            <div className="mt-4"><Link href="/membros" className="btn btn-primary">Encontrar amigos</Link></div>
          </Empty>
        )}
      </Section>

      <div className="grid gap-x-12 md:grid-cols-[minmax(0,1fr)_260px]">
        <Section title="Atividade">
          {items.length ? <Feed items={items} /> : <Empty>Nada por aqui ainda. Abra um jogo e marque o que você está jogando.</Empty>}
          <div className="mt-4 flex justify-between">
            {before ? <Link href="/" className="btn">Mais recentes</Link> : <span />}
            {feed.length > limit && <Link href={`/?antes=${page[page.length - 1].id}`} className="btn">Mais antigas</Link>}
          </div>
        </Section>
        <aside>
          <Section title="Você está jogando" href={`/u/${viewer.username}/jogos?status=jogando`}>
            {playing.length ? (
              <div className="grid grid-cols-3 gap-2">{playing.map(({ game }) => <Poster key={game.id} game={game} />)}</div>
            ) : (
              <p className="text-[15px]">Nenhum jogo em andamento.</p>
            )}
          </Section>
          <Section title="Em alta" href="/jogos">
            <div className="grid grid-cols-3 gap-2">
              <Suspense fallback={Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-2/3 rounded-[4px] bg-raised" />)}>
                <PopularPosters />
              </Suspense>
            </div>
          </Section>
        </aside>
      </div>

      <Suspense fallback={null}><PopularReviews viewerId={viewer.id} /></Suspense>
    </div>
  );
}

async function Landing() {
  const [popular, reviews, lists] = await Promise.all([
    popularGames(12),
    getPopularReviews(4),
    getLists({ popular: true, limit: 3 }),
  ]);
  const hero = popular[0] ? await getGame(popular[0].slug) : null;
  return (
    <>
      <Backdrop url={hero?.backdropUrl ?? null} />
      <div className="wrap relative">
        <div className="pt-48 text-center sm:pt-72">
          <h1 className="font-serif text-3xl leading-tight font-bold text-balance text-ink sm:text-[2.6rem]">
            Registre os jogos que você jogou.
            <br />
            Guarde os que quer jogar.
            <br />
            Conte aos amigos o que vale a pena.
          </h1>
          <Link href="/entrar" className="btn btn-primary mt-7 h-11 px-6 text-base">Criar conta grátis</Link>
        </div>

        <Section title="Populares" href="/jogos" className="mt-14">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">{popular.map((g) => <Poster key={g.id} game={g} eager />)}</div>
        </Section>

        <Section title="O que dá para fazer">
          <ul className="grid gap-x-10 gap-y-5 text-[15px] leading-relaxed sm:grid-cols-2">
            {[
              ["Sua coleção organizada", "Marque cada jogo como jogando, finalizado, pensando em jogar, pausado ou abandonado, com horas, datas e plataforma."],
              ["Notas e reviews", "Dê notas em meias estrelas e escreva o que achou de cada jogo."],
              ["Listas", "Junte jogos por qualquer tema, em ranking ou não, públicas ou só para você."],
              ["Amigos", "Acompanhe o que eles jogam, curta e comente as reviews deles."],
              ["Níveis e missões", "Ganhe XP ao avaliar, curtir e finalizar jogos, suba de nível e complete missões."],
            ].map(([title, text]) => (
              <li key={title}><h3 className="font-semibold text-ink">{title}</h3><p>{text}</p></li>
            ))}
          </ul>
        </Section>

        {reviews.length > 0 && <Section title="Reviews populares">{reviews.map((r) => <ReviewCard key={r.id} review={r} />)}</Section>}
        {lists.length > 0 && (
          <Section title="Listas populares" href="/listas">
            <div className="grid gap-6 sm:grid-cols-3">{lists.map((l) => <ListCard key={l.id} list={l} />)}</div>
          </Section>
        )}
      </div>
    </>
  );
}
