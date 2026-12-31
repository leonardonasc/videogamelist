import { notFound } from "next/navigation";
import { ListCard } from "@/components/list-card";
import { Poster } from "@/components/poster";
import { Empty, Pager, Section, toPage } from "@/components/ui";
import { getViewer } from "@/server/auth";
import { getLibrary, getLists, getUser } from "@/server/queries";

const SIZE = 70;

export default async function LikesPage({ params, searchParams }: PageProps<"/u/[username]/curtidas">) {
  const [viewer, { username }, query] = await Promise.all([getViewer(), params, searchParams]);
  const user = await getUser(username);
  if (!user) notFound();
  const page = toPage(query.pagina);
  const [games, lists] = await Promise.all([
    getLibrary(user.id, { liked: true, limit: SIZE + 1, offset: (page - 1) * SIZE }),
    getLists({ likedBy: user.id, viewerId: viewer?.id, limit: 6 }),
  ]);
  return (
    <>
      <Section title="Jogos curtidos" className="mt-6">
        {games.length ? <div className="poster-grid">{games.slice(0, SIZE).map((e) => <Poster key={e.game.id} game={e.game} platinum={e.platinum} />)}</div> : <Empty>Nenhum jogo curtido ainda.</Empty>}
        <Pager page={page} hasNext={games.length > SIZE} href={(p) => `/u/${user.username}/curtidas?pagina=${p}`} />
      </Section>
      {lists.length > 0 && (
        <Section title="Listas curtidas">
          <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 md:grid-cols-3">{lists.map((l) => <ListCard key={l.id} list={l} />)}</div>
        </Section>
      )}
    </>
  );
}
