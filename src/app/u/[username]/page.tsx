import { Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UnlockItem } from "@/components/achievements";
import { Feed } from "@/components/feed";
import { ListCard } from "@/components/list-card";
import { Poster } from "@/components/poster";
import { ReviewCard } from "@/components/review";
import { Histogram, LikedMark, Stars } from "@/components/stars";
import { Backdrop, Empty, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { formatHours, plural, STATUS, STATUSES } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getSteamGames, getSteamSummary, getUnlocks } from "@/server/achievements";
import { getFavorites, getFeed, getFriendIds, getLibrary, getLists, getReviews, getUser, getUsers, getUserStats } from "@/server/queries";

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const [viewer, { username }] = await Promise.all([getViewer(), params]);
  const user = await getUser(username);
  if (!user) notFound();
  const friendIds = await getFriendIds(user.id);
  const [favorites, playing, recent, reviews, lists, stats, friends, activity, steam, platinums, recentUnlocks, rarest] = await Promise.all([
    getFavorites(user.id),
    getLibrary(user.id, { status: "playing", limit: 4 }),
    getLibrary(user.id, { limit: 4 }),
    getReviews({ userIds: [user.id], withBody: true, viewerId: viewer?.id, limit: 3 }),
    getLists({ userId: user.id, viewerId: viewer?.id, limit: 3 }),
    getUserStats(user.id),
    getUsers(friendIds.slice(0, 24)),
    getFeed({ userIds: [user.id] }, 8),
    getSteamSummary(user.id),
    getSteamGames(user.id, { sort: "recentes", perfect: true, limit: 8 }),
    getUnlocks(user.id, "recentes", 6),
    getUnlocks(user.id, "raras", 5),
  ]);
  const base = `/u/${user.username}`;
  const mine = viewer?.id === user.id;
  const row = "grid grid-cols-4 gap-2.5";
  return (
    <>
      {!user.banner && <Backdrop dim url={favorites[0]?.backdropUrl ?? null} />}
      <div className="relative grid gap-x-12 md:grid-cols-[minmax(0,1fr)_240px]">
        <div>
          <Section title="Jogos favoritos">
            {favorites.length ? (
              <div className={row}>{favorites.map((f) => <Poster key={f.game.id} game={f.game} platinum={f.platinum} eager />)}</div>
            ) : (
              <p className="text-[15px]">
                {mine ? <>Escolha até quatro em <Link href="/configuracoes" className="link font-semibold">Configurações</Link>, ou clique com o botão direito em um jogo.</> : "Nenhum favorito ainda."}
              </p>
            )}
          </Section>
          {playing.length > 0 && (
            <Section title="Jogando agora" href={`${base}/jogos?status=jogando`}>
              <div className={row}>{playing.map((e) => <Poster key={e.game.id} game={e.game} platinum={e.platinum} />)}</div>
            </Section>
          )}
          {steam ? (
            <>
              <Section title="Platinas" href={`${base}/conquistas?mostrar=platinas`} more={plural(steam.perfect, "jogo", "jogos")}>
                {platinums.length ? (
                  <ul className={row}>
                    {platinums.map((p) => (
                      <li key={p.game.id}>
                        <Poster game={p.game} platinum />
                        <p className="mt-1 flex items-center gap-1.5 text-sm"><Trophy aria-hidden className="size-3.5 text-orange" />{plural(p.total, "conquista", "conquistas")}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[15px]">Nenhum jogo com todas as conquistas ainda.</p>
                )}
              </Section>
              <Section title="Conquistas recentes" href={`${base}/conquistas`} more={`Todas as ${steam.unlocked.toLocaleString("pt-BR")}`}>
                {recentUnlocks.length ? (
                  <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{recentUnlocks.map((u) => <UnlockItem key={`${u.game.id}-${u.key}`} unlock={u} />)}</ul>
                ) : (
                  <p className="text-[15px]">Nenhuma conquista desbloqueada ainda.</p>
                )}
              </Section>
            </>
          ) : (
            mine && (
              <Section title="Conquistas e platinas">
                <p className="text-[15px]"><Link href="/configuracoes#steam" className="link font-semibold">Conecte sua Steam</Link> para mostrar aqui o que você desbloqueou e os jogos que platinou.</p>
              </Section>
            )
          )}
          <Section title="Atualizados por último" href={`${base}/jogos`}>
            {recent.length ? (
              <ul className={row}>
                {recent.map((e) => (
                  <li key={e.game.id}>
                    <Poster game={e.game} platinum={e.platinum} />
                    <p className="mt-1 truncate text-sm">{e.rating ? <Stars rating={e.rating} /> : e.status ? STATUS[e.status].label : e.hours !== null && formatHours(e.hours)} <LikedMark liked={e.liked} /></p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhum jogo na conta ainda.</Empty>
            )}
          </Section>
          {reviews.length > 0 && <Section title="Reviews recentes" href={`${base}/reviews`}>{reviews.map((r) => <ReviewCard key={r.id} review={r} />)}</Section>}
          {activity.length > 0 && <Section title="Atividade"><Feed items={activity} /></Section>}
        </div>
        <aside>
          {user.bio && <Section title="Bio"><p className="prose-text">{user.bio}</p></Section>}
          <Section title="Notas" href={`${base}/estatisticas`} more="Estatísticas"><Histogram {...stats.ratings} /></Section>
          <Section title="Coleção" href={`${base}/jogos`} more="Todos">
            <ul className="space-y-1.5 text-[15px]">
              {STATUSES.map((s) => (
                <li key={s}>
                  <Link href={`${base}/jogos?status=${STATUS[s].path}`} className="flex items-center gap-2.5 hover:text-ink">
                    <span className="size-2.5 rounded-full" style={{ background: STATUS[s].color }} />
                    {STATUS[s].label}
                    <span className="ml-auto text-ink tabular-nums">{stats.byStatus[s]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
          {rarest.length > 0 && (
            <Section title="Conquistas mais raras" href={`${base}/conquistas`} more="Todas">
              <ul className="space-y-3">{rarest.map((u) => <UnlockItem key={`${u.game.id}-${u.key}`} unlock={u} />)}</ul>
            </Section>
          )}
          {friends.length > 0 && (
            <Section title="Amigos" href={`${base}/amigos`} more="Todos">
              <div className="flex flex-wrap gap-1.5">
                {friends.map((f) => <UserLink key={f.id} user={f} className="rounded-full"><Avatar user={f} size={36} /><span className="sr-only">{f.name}</span></UserLink>)}
              </div>
            </Section>
          )}
          {lists.length > 0 && (
            <Section title="Listas" href={`${base}/listas`} more="Todas">
              <div className="space-y-6">{lists.map((l) => <ListCard key={l.id} list={l} showOwner={false} />)}</div>
            </Section>
          )}
        </aside>
      </div>
    </>
  );
}
