"use client";

import { BookOpen, CalendarDays, Copy, Gamepad2, List, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { UserCard } from "@/lib/shared";
import { addFriend, removeFriend } from "@/server/actions";
import { ContextArea, type MenuEntry } from "./menu";
import { copyLink } from "./poster";
import { report, useApp } from "./providers";

const COLORS = ["#8a4b2a", "#2f6b4f", "#2b5f8a", "#7a3b63", "#5a5a2a", "#4a4a86"];

export function Avatar({ user, size = 32 }: { user: UserCard; size?: number }) {
  const color = COLORS[[...user.username].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return user.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- foto pequena servida pela própria API
    <img src={user.image} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white uppercase"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
    >
      {user.name.slice(0, 1)}
    </span>
  );
}

/** Link para um perfil, com menu de botão direito. */
export function UserLink({ user, children, className = "" }: { user: UserCard; children?: ReactNode; className?: string }) {
  const app = useApp();
  const router = useRouter();
  const base = `/u/${user.username}`;
  const friends = app.library?.friends.includes(user.id);
  const menu: MenuEntry[] = [
    { label: `Perfil de ${user.name}`, icon: BookOpen, onSelect: () => router.push(base) },
    { label: "Jogos", icon: Gamepad2, onSelect: () => router.push(`${base}/jogos`) },
    { label: "Diário", icon: CalendarDays, onSelect: () => router.push(`${base}/diario`) },
    { label: "Listas", icon: List, onSelect: () => router.push(`${base}/listas`) },
    "separator",
  ];
  if (app.viewer && app.viewer.id !== user.id) {
    menu.push(
      friends
        ? {
            label: "Desfazer amizade",
            icon: UserMinus,
            danger: true,
            onSelect: async () => {
              const sure = await app.confirm({
                title: `Desfazer amizade com ${user.name}?`,
                description: "Vocês deixam de ver a atividade um do outro na página inicial.",
                action: "Desfazer amizade",
              });
              if (sure && (await report(removeFriend(user.id), "Amizade desfeita."))) void app.reload();
            },
          }
        : {
            label: "Adicionar amigo",
            icon: UserPlus,
            onSelect: async () => {
              if (await report(addFriend(user.id), "Convite enviado.")) void app.reload();
            },
          },
    );
  }
  menu.push({ label: "Copiar link", icon: Copy, onSelect: () => void copyLink(base) });
  return (
    <ContextArea entries={menu}>
      <Link href={base} className={className || "link font-semibold"}>
        {children ?? user.name}
      </Link>
    </ContextArea>
  );
}
