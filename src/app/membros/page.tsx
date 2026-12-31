import type { Metadata } from "next";
import { FriendButton } from "@/components/social";
import { Empty, first, PageTitle, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { plural } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { findMembers, getFriendStates, getPendingRequests } from "@/server/queries";

export const metadata: Metadata = { title: "Membros" };

export default async function MembersPage({ searchParams }: PageProps<"/membros">) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const query = (first(params.q) ?? "").trim().replace(/^@/, "").slice(0, 50);
  const [members, requests] = await Promise.all([findMembers(query), viewer ? getPendingRequests(viewer.id) : null]);
  const states = viewer ? await getFriendStates(viewer.id, members.map((m) => m.id)) : null;
  return (
    <div className="wrap">
      <PageTitle>Membros</PageTitle>
      <form action="/membros" role="search" className="mt-5 flex gap-2">
        <input type="search" name="q" aria-label="Buscar membros" placeholder="Nome ou usuário" defaultValue={query} key={query} maxLength={50} className="field" />
        <button type="submit" className="btn h-auto">Buscar</button>
      </form>
      {requests && requests.received.length > 0 && (
        <Section title="Convites recebidos">
          <ul className="divide-y divide-line">
            {requests.received.map((user) => (
              <li key={user.id} className="flex items-center gap-3 py-3">
                <UserLink user={user} className="shrink-0"><Avatar user={user} size={40} /></UserLink>
                <span className="min-w-0 flex-1"><UserLink user={user} /> <span className="text-sm text-mute">@{user.username}</span></span>
                <FriendButton user={user} state="received" />
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={query ? `Resultados para “${query}”` : "Mais ativos"}>
        {members.length ? (
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <UserLink user={m} className="shrink-0"><Avatar user={m} size={40} /></UserLink>
                <div className="min-w-0 flex-1">
                  <p><UserLink user={m} /> <span className="text-sm text-mute">@{m.username}</span></p>
                  <p className="truncate text-sm">{plural(m.games, "jogo", "jogos")}{m.bio && ` · ${m.bio}`}</p>
                </div>
                {states && <FriendButton user={m} state={states[m.id]} />}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{query ? "Ninguém com esse nome." : "Ainda não há membros."}</Empty>
        )}
      </Section>
    </div>
  );
}
