import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BannerButton } from "@/components/banner";
import { ColorButton } from "@/components/profile-color";
import { GameColors } from "@/components/game-theme";
import { LevelBadge } from "@/components/level-badge";
import { PlatformIcons, SteamIcon } from "@/components/platform-icon";
import { FriendButton } from "@/components/social";
import { ProfileTabs } from "@/components/tabs";
import { ProfileBanner } from "@/components/ui";
import { Avatar } from "@/components/user";
import { getViewer } from "@/server/auth";
import { getSteamSummary } from "@/server/achievements";
import { getPlayer } from "@/server/progress";
import { getFriendIds, getFriendStates, getUser, getUserStats, getUserTaste } from "@/server/queries";

export async function generateMetadata({ params }: LayoutProps<"/u/[username]">): Promise<Metadata> {
  const user = await getUser((await params).username);
  return user ? { title: user.name, description: user.bio ?? undefined } : { title: "Perfil não encontrado" };
}

export default async function ProfileLayout({ params, children }: LayoutProps<"/u/[username]">) {
  const [viewer, { username }] = await Promise.all([getViewer(), params]);
  const user = await getUser(username);
  if (!user) notFound();
  const [stats, player, taste, friends, steam, states] = await Promise.all([
    getUserStats(user.id),
    getPlayer(user.id),
    getUserTaste(user.id),
    getFriendIds(user.id),
    getSteamSummary(user.id),
    viewer ? getFriendStates(viewer.id, [user.id]) : null,
  ]);
  const base = `/u/${user.username}`;
  const numbers = [
    { href: `${base}/jogos`, n: stats.total, label: "Jogos" },
    { href: `${base}/conquistas`, n: steam?.unlocked ?? 0, label: "Conquistas" },
    { href: `${base}/conquistas?mostrar=platinas`, n: steam?.perfect ?? 0, label: "Platinas" },
    { href: `${base}/reviews`, n: stats.reviews, label: "Reviews" },
    { href: `${base}/amigos`, n: friends.length, label: "Amigos" },
  ];
  return (
    <div className="wrap">
      {user.color && <GameColors color={user.color} bars />}
      {user.banner && <ProfileBanner url={user.banner.url} position={user.banner.position} />}
      <header className={`relative z-10 flex flex-wrap items-center gap-x-5 gap-y-4 ${user.banner ? "mt-40 rounded-md bg-bg/85 p-4 sm:mt-56" : "pt-10"}`}>
        <Avatar user={user} size={84} />
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="min-w-0 text-2xl font-bold break-words text-ink">{user.name}</h1>
            <LevelBadge level={player.level} xp={player.xp} username={user.username} />
          </div>
          {user.location && <p className="text-[15px]">{user.location}</p>}
          {user.website && (
            <a href={user.website} target="_blank" rel="nofollow noreferrer" className="link block truncate text-sm">
              {user.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
            </a>
          )}
          {(steam || taste.platforms.length > 0) && (
            <div className="mt-1.5 flex items-center gap-2">
              {steam && (
                <a href={steam.profileUrl} target="_blank" rel="nofollow noreferrer" aria-label={`Perfil na Steam: ${steam.personaName}`} title="Perfil na Steam" className="text-mute hover:text-ink">
                  <SteamIcon className="size-[18px]" />
                </a>
              )}
              <PlatformIcons names={taste.platforms} className="size-[18px]" />
            </div>
          )}
          <div className="mt-2">
            {viewer?.id === user.id ? (
              <div className="flex flex-wrap gap-2">
                <Link href="/configuracoes" className="btn h-8">Editar perfil</Link>
                <BannerButton current={user.banner} />
                <ColorButton current={user.color} />
              </div>
            ) : (
              states && <FriendButton user={{ id: user.id, name: user.name, username: user.username, image: user.image }} state={states[user.id]} />
            )}
          </div>
        </div>
        <ul className="grid w-full grid-cols-3 gap-y-3 sm:flex sm:w-auto sm:divide-x sm:divide-line">
          {numbers.map((item) => (
            <li key={item.label} className="text-center sm:px-3.5 sm:first:pl-0 sm:last:pr-0">
              <Link href={item.href} className="group block">
                <span className="block text-xl font-bold text-ink tabular-nums group-hover:text-blue">{item.n.toLocaleString("pt-BR")}</span>
                <span className="text-sm whitespace-nowrap">{item.label}</span>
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
