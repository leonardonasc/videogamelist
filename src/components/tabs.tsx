"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { plural } from "@/lib/shared";
import { markNotificationsRead } from "@/server/actions";
import { useApp } from "./providers";

function Tabs({ label, base, tabs, className }: { label: string; base: string; tabs: [path: string, label: ReactNode][]; className: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={`flex overflow-x-auto ${className}`}>
      {tabs.map(([path, text]) => {
        const active = pathname === base + path;
        return (
          <Link
            key={path}
            href={base + path}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 px-3 py-2.5 text-[15px] whitespace-nowrap ${active ? "border-accent text-ink" : "border-transparent hover:text-ink"}`}
          >
            {text}
          </Link>
        );
      })}
    </nav>
  );
}

/** `achievements`: quantas o jogo tem, ou null enquanto não se sabe. */
export function GameTabs({ slug, achievements }: { slug: string; achievements?: number | null }) {
  const tabs: [string, ReactNode][] = [
    ["", "Sobre"],
    ...(achievements === undefined
      ? []
      : [["/conquistas", <>Conquistas{" "}{achievements !== null && <span className="ml-0.5 text-sm text-mute tabular-nums">{achievements.toLocaleString("pt-BR")}</span>}</>] as [string, ReactNode]]),
    ["/ranking", "Ranking"],
  ];
  return <Tabs label="Seções do jogo" base={`/jogo/${slug}`} tabs={tabs} className="-mt-2 mb-6 border-b border-line" />;
}

export function ProfileTabs({ username }: { username: string }) {
  const tabs: [string, string][] = [
    ["", "Perfil"],
    ["/jogos", "Jogos"],
    ["/reviews", "Reviews"],
    ["/listas", "Listas"],
    ["/curtidas", "Curtidas"],
    ["/amigos", "Amigos"],
    ["/conquistas", "Conquistas"],
    ["/missoes", "Missões"],
    ["/estatisticas", "Estatísticas"],
  ];
  return <Tabs label="Seções do perfil" base={`/u/${username}`} tabs={tabs} className="mt-6 rounded-md border border-line bg-panel px-2" />;
}

/** Quanto da lista quem está logado já terminou. */
export function ListProgress({ gameIds }: { gameIds: number[] }) {
  const { viewer, library } = useApp();
  if (!viewer || !library || !gameIds.length) return null;
  const done = gameIds.filter((id) => library.entries[id]?.status === "completed").length;
  const percent = Math.round((done / gameIds.length) * 100);
  return (
    <div className="mt-6 rounded-md bg-panel p-3">
      <p className="flex justify-between text-sm">
        <span>Você finalizou {done} de {plural(gameIds.length, "jogo", "jogos")}</span>
        <span className="text-ink tabular-nums">{percent}%</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Marca tudo como lido ao abrir a página, mantendo o destaque do que era novo. */
export function UnreadDot({ unread }: { unread: boolean }) {
  const [wasUnread] = useState(unread);
  return wasUnread ? <span className="mt-2 size-2 shrink-0 rounded-full bg-orange"><span className="sr-only">Nova</span></span> : null;
}

export function MarkRead({ unread }: { unread: number }) {
  const { setUnread } = useApp();
  useEffect(() => {
    if (!unread) return;
    void markNotificationsRead().then((r) => r.ok && setUnread(0)).catch(() => {});
  }, [unread, setUnread]);
  return null;
}
