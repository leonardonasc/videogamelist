import Link from "next/link";
import { notFound } from "next/navigation";
import { FriendButton } from "@/components/social";
import { Empty, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import type { UserCard } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { type FriendState, getFriendIds, getFriendStates, getPendingRequests, getUser, getUsers } from "@/server/queries";

function People({ users, state }: { users: UserCard[]; state: (id: string) => FriendState | null }) {
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2">
      {users.map((u) => {
        const s = state(u.id);
        return (
          <li key={u.id} className="flex items-center gap-3 border-b border-line py-3">
            <UserLink user={u} className="shrink-0"><Avatar user={u} size={40} /></UserLink>
            <div className="min-w-0 flex-1 leading-snug">
              <UserLink user={u} />
              <p className="truncate text-sm text-mute">@{u.username}</p>
            </div>
            {s && <FriendButton user={u} state={s} />}
          </li>
        );
      })}
    </ul>
  );
}

export default async function FriendsPage({ params }: PageProps<"/u/[username]/amigos">) {
  const [viewer, { username }] = await Promise.all([getViewer(), params]);
  const user = await getUser(username);
  if (!user) notFound();
  const mine = viewer?.id === user.id;
  const [friends, pending] = await Promise.all([getUsers(await getFriendIds(user.id)), mine ? getPendingRequests(user.id) : null]);
  const states = viewer ? await getFriendStates(viewer.id, friends.map((f) => f.id)) : null;
  return (
    <>
      {pending && pending.received.length > 0 && <Section title="Convites recebidos" className="mt-6"><People users={pending.received} state={() => "received"} /></Section>}
      <Section title="Amigos" className="mt-6">
        {friends.length ? (
          <People users={friends} state={(id) => states?.[id] ?? null} />
        ) : (
          <Empty>
            Nenhum amigo ainda.
            {mine && <div className="mt-4"><Link href="/membros" className="btn btn-primary">Encontrar amigos</Link></div>}
          </Empty>
        )}
      </Section>
      {pending && pending.sent.length > 0 && <Section title="Convites enviados"><People users={pending.sent} state={() => "sent"} /></Section>}
    </>
  );
}
