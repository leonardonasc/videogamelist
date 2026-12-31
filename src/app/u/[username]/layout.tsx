import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FriendButton } from "@/components/social";
import { ProfileTabs } from "@/components/tabs";
import { Avatar } from "@/components/user";
import { getViewer } from "@/server/auth";
import { getFriendIds, getFriendStates, getUser, getUserStats } from "@/server/queries";

export async function generateMetadata({ params }: LayoutProps<"/u/[username]">): Promise<Metadata> {
  const user = await getUser((await params).username);
  return user ? { title: `${user.name} (@${user.username})`, description: user.bio ?? undefined } : { title: "Perfil não encontrado" };
}

export default async function ProfileLayout({ params, children }: LayoutProps<"/u/[username]">) {
  const [viewer, { username }] = await Promise.all([getViewer(), params]);
  const user = await getUser(username);
  if (!user) notFound();
  const [stats, friends, states] = await Promise.all([
    getUserStats(user.id),
    getFriendIds(user.id),
    viewer ? getFriendStates(viewer.id, [user.id]) : null,
  ]);
  const base = `/u/${user.username}`;
  const numbers = [
    { href: `${base}/jogos`, n: stats.total, label: "Jogos" },
    { href: `${base}/diario`, n: stats.loggedThisYear, label: "Este ano" },
    { href: `${base}/reviews`, n: stats.reviews, label: "Reviews" },
    { href: `${base}/amigos`, n: friends.length, label: "Amigos" },
  ];
  return (
    <div className="wrap">
      <header className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-4 pt-10">
        <Avatar user={user} size={84} />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl font-bold break-words text-ink">{user.name}</h1>
          <p className="text-[15px]">@{user.username}{user.location && ` · ${user.location}`}</p>
          {user.website && (
            <a href={user.website} target="_blank" rel="nofollow noreferrer" className="link block truncate text-sm">
              {user.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
            </a>
          )}
          <div className="mt-2">
            {viewer?.id === user.id ? (
              <Link href="/configuracoes" className="btn h-8">Editar perfil</Link>
            ) : (
              states && <FriendButton user={{ id: user.id, name: user.name, username: user.username, image: user.image }} state={states[user.id]} />
            )}
          </div>
        </div>
        <ul className="flex divide-x divide-line">
          {numbers.map((item) => (
            <li key={item.label} className="px-4 text-center first:pl-0 last:pr-0">
              <Link href={item.href} className="group block">
                <span className="block text-xl font-bold text-ink tabular-nums group-hover:text-blue">{item.n.toLocaleString("pt-BR")}</span>
                <span className="text-sm">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </header>
      <div className="relative z-10"><ProfileTabs username={user.username} /></div>
      {children}
    </div>
  );
}
