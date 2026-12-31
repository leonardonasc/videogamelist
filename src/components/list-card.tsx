"use client";

import { BookOpen, Copy, Heart, Lock, MessageSquare, PenLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { plural } from "@/lib/shared";
import { deleteList, setLike } from "@/server/actions";
import type { ListSummary } from "@/server/queries";
import { Cover } from "./cover";
import { ContextArea, MenuButton, type MenuEntry } from "./menu";
import { copyLink } from "./poster";
import { report, useApp } from "./providers";
import { Avatar, UserLink } from "./user";

function useListMenu(list: ListSummary, afterDelete?: string): MenuEntry[] {
  const app = useApp();
  const router = useRouter();
  const href = `/lista/${list.id}`;
  const menu: MenuEntry[] = [
    { label: "Abrir lista", icon: BookOpen, onSelect: () => router.push(href) },
    { label: "Copiar link", icon: Copy, onSelect: () => void copyLink(href) },
  ];
  if (app.viewer) {
    menu.push({
      label: "Curtir",
      icon: Heart,
      checked: list.likedByMe,
      onSelect: () => void report(setLike({ target: { listId: list.id }, liked: !list.likedByMe })),
    });
  }
  if (app.viewer?.id === list.user.id) {
    menu.push(
      "separator",
      { label: "Editar", icon: PenLine, onSelect: () => router.push(`${href}/editar`) },
      {
        label: "Excluir",
        icon: Trash2,
        danger: true,
        onSelect: async () => {
          const sure = await app.confirm({
            title: `Excluir “${list.title}”?`,
            description: "A lista, as curtidas e os comentários dela serão apagados de vez.",
            action: "Excluir lista",
          });
          if (sure && (await report(deleteList(list.id), "Lista excluída."))) {
            void app.reload();
            if (afterDelete) router.push(afterDelete);
          }
        },
      },
    );
  }
  return menu;
}

export function ListOptions({ list }: { list: ListSummary }) {
  return (
    <MenuButton entries={useListMenu(list, `/u/${list.user.username}/listas`)} label="Opções da lista" className="btn">
      Opções
    </MenuButton>
  );
}

/** Lista com as capas empilhadas, como no Letterboxd. */
export function ListCard({ list, showOwner = true }: { list: ListSummary; showOwner?: boolean }) {
  return (
    <ContextArea entries={useListMenu(list)}>
      <article>
        <Link href={`/lista/${list.id}`} aria-label={list.title} tabIndex={-1} className="group/list relative flex rounded-[4px]">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="relative block w-[28%] not-first:-ml-[10%]" style={{ zIndex: 5 - i }}>
              {list.covers[i] ? (
                <Cover game={list.covers[i]} />
              ) : (
                <span className="block aspect-2/3 rounded-[4px] border border-line bg-panel" />
              )}
            </span>
          ))}
          <span className="absolute inset-0 z-10 rounded-[4px] border-[3px] border-transparent transition-colors group-hover/list:border-[#00e054]" />
        </Link>
        <h3 className="mt-2.5 font-serif text-lg leading-snug font-bold break-words">
          <Link href={`/lista/${list.id}`} className="link">{list.title}</Link>
          {!list.isPublic && <Lock aria-label="Lista privada" className="ml-1.5 inline size-3.5 text-mute" />}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
          {showOwner && (
            <UserLink user={list.user} className="link inline-flex items-center gap-1.5 font-semibold">
              <Avatar user={list.user} size={18} /> {list.user.name}
            </UserLink>
          )}
          <span>{plural(list.games, "jogo", "jogos")}</span>
          <span className="inline-flex items-center gap-1" aria-label={plural(list.likes, "curtida", "curtidas")}>
            <Heart className="size-3.5" /> {list.likes}
          </span>
          <span className="inline-flex items-center gap-1" aria-label={plural(list.comments, "comentário", "comentários")}>
            <MessageSquare className="size-3.5" /> {list.comments}
          </span>
        </p>
      </article>
    </ContextArea>
  );
}
