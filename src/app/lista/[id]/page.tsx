import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ListOptions } from "@/components/list-card";
import { Poster } from "@/components/poster";
import { Comments, LikeButton } from "@/components/social";
import { ListProgress } from "@/components/tabs";
import { Backdrop, Empty, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { plural, toId, year } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getComments, getListItems, getLists } from "@/server/queries";

const load = cache(async (raw: string) => {
  const id = toId(raw);
  if (!id) return null;
  const viewer = await getViewer();
  return (await getLists({ id, viewerId: viewer?.id }))[0] ?? null;
});

export async function generateMetadata({ params }: PageProps<"/lista/[id]">): Promise<Metadata> {
  const list = await load((await params).id);
  return { title: list ? `${list.title}, por ${list.user.name}` : "Lista não encontrada", description: list?.description ?? undefined };
}

export default async function ListPage({ params }: PageProps<"/lista/[id]">) {
  const list = await load((await params).id);
  if (!list) notFound();
  const [viewer, items, comments] = await Promise.all([getViewer(), getListItems(list.id), getComments({ listId: list.id })]);
  const backdrop = items[0]?.backdropUrl ?? null;
  const detailed = items.some((i) => i.note);
  return (
    <>
      <Backdrop url={backdrop} />
      <div className={`wrap relative ${backdrop ? "pt-44 sm:pt-72" : "pt-8"}`}>
        <p className="flex items-center gap-2 text-[15px]">
          <UserLink user={list.user} className="shrink-0"><Avatar user={list.user} size={26} /></UserLink>
          <span>Lista de <UserLink user={list.user} /></span>
          <span className="text-mute">· {plural(list.games, "jogo", "jogos")}{!list.isPublic && " · privada"}</span>
        </p>
        <h1 className="mt-2 font-serif text-3xl leading-tight font-bold text-balance break-words text-ink">{list.title}</h1>
        {list.description && <p className="prose-text mt-3 max-w-[65ch]">{list.description}</p>}
        <div className="mt-4 flex items-center gap-4">
          <LikeButton target={{ listId: list.id }} likes={list.likes} liked={list.likedByMe} />
          <span className="ml-auto"><ListOptions list={list} /></span>
        </div>
        <ListProgress gameIds={items.map((i) => i.game.id)} />

        {!items.length ? (
          <div className="mt-6"><Empty>Esta lista ainda não tem jogos.</Empty></div>
        ) : detailed ? (
          <ol className="mt-6 divide-y divide-line">
            {items.map((item, i) => (
              <li key={item.game.id} className="flex gap-4 py-4">
                {list.ranked && <span className="w-7 pt-1 text-right font-serif text-xl text-ink tabular-nums">{i + 1}</span>}
                <div className="w-[70px] shrink-0"><Poster game={item.game} owner={{ id: list.user.id, status: item.status }} /></div>
                <div className="min-w-0">
                  <h2 className="font-serif text-xl leading-tight font-bold">
                    <Link href={`/jogo/${item.game.slug}`} className="link">{item.game.name}</Link>{" "}
                    <span className="font-sans text-sm font-normal text-mute">{year(item.game.releaseDate)}</span>
                  </h2>
                  {item.note && <p className="prose-text mt-1.5">{item.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <ol className="poster-grid mt-6">
            {items.map((item, i) => (
              <li key={item.game.id}>
                <Poster game={item.game} owner={{ id: list.user.id, status: item.status }} />
                {list.ranked && <p className="mt-1 text-center text-sm tabular-nums">{i + 1}</p>}
              </li>
            ))}
          </ol>
        )}

        <Section title="Comentários">
          <Comments target={{ listId: list.id }} comments={comments} />
          {!viewer && <p className="text-[15px]"><Link href={`/entrar?voltar=/lista/${list.id}`} className="link font-semibold">Entre</Link> para comentar.</p>}
        </Section>
      </div>
    </>
  );
}
