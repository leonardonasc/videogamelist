"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { plural } from "@/lib/shared";
import { markNotificationsRead } from "@/server/actions";
import { useApp } from "./providers";

export function ProfileTabs({ username }: { username: string }) {
  const pathname = usePathname();
  const base = `/u/${username}`;
  const tabs = [
    ["", "Perfil"],
    ["/jogos", "Jogos"],
    ["/diario", "Diário"],
    ["/reviews", "Reviews"],
    ["/listas", "Listas"],
    ["/curtidas", "Curtidas"],
    ["/amigos", "Amigos"],
    ["/estatisticas", "Estatísticas"],
  ];
  return (
    <nav aria-label="Seções do perfil" className="mt-6 flex overflow-x-auto rounded-md border border-line bg-panel px-2">
      {tabs.map(([path, label]) => {
        const active = pathname === base + path;
        return (
          <Link
            key={path}
            href={base + path}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 px-3 py-2.5 text-[15px] whitespace-nowrap ${active ? "border-green text-ink" : "border-transparent hover:text-ink"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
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
        <div className="h-full rounded-full bg-green" style={{ width: `${percent}%` }} />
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
