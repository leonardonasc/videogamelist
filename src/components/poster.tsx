"use client";

import {
  BookOpen,
  Copy,
  ExternalLink,
  Gamepad2,
  Heart,
  ListPlus,
  LogIn,
  Monitor,
  PenLine,
  Plus,
  SlidersHorizontal,
  Star,
  Trash2,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { type GameCard, STATUS, STATUSES, year } from "@/lib/shared";
import { Cover } from "./cover";
import { ContextArea, MenuButton, type MenuEntry } from "./menu";
import { useApp } from "./providers";

export async function copyLink(path: string) {
  try {
    await navigator.clipboard.writeText(new URL(path, location.origin).href);
    toast.success("Link copiado.");
  } catch {
    toast.error("O navegador não deixou copiar o link.");
  }
}

/** Itens que colocam o jogo na conta com um status. */
export function useStatusItems(game: GameCard) {
  const app = useApp();
  const { status } = app.entryOf(game.id);
  return STATUSES.map((s) => ({
    label: STATUS[s].label,
    checked: status === s,
    onSelect: () => void app.updateEntry(game.id, { status: s }, `${game.name}: ${STATUS[s].label.toLowerCase()}.`),
  }));
}

/** Tudo que dá para fazer com um jogo, usado no botão direito e no botão “…”. */
export function useGameMenu(game: GameCard): MenuEntry[] {
  const app = useApp();
  const router = useRouter();
  const statusItems = useStatusItems(game);
  const href = `/jogo/${game.slug}`;
  const navigation: MenuEntry[] = [
    { label: "Abrir página do jogo", icon: BookOpen, onSelect: () => router.push(href) },
    { label: "Abrir em nova aba", icon: ExternalLink, onSelect: () => void window.open(href, "_blank", "noopener") },
    { label: "Copiar link", icon: Copy, onSelect: () => void copyLink(href) },
  ];
  if (!app.viewer) {
    return [{ label: "Entrar para registrar", icon: LogIn, onSelect: () => router.push("/entrar") }, "separator", ...navigation];
  }
  const entry = app.entryOf(game.id);
  const favorite = app.library?.favorites.includes(game.id) ?? false;
  return [
    {
      label: entry.status ? STATUS[entry.status].label : "Definir status",
      icon: Gamepad2,
      items: [
        ...statusItems,
        ...(entry.status || entry.rating
          ? (["separator", { label: "Remover da conta", icon: Trash2, danger: true, onSelect: () => void app.removeGame(game) }] as MenuEntry[])
          : []),
      ],
    },
    {
      label: "Nota",
      icon: Star,
      items: [
        ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((r) => ({
          label: "★".repeat(Math.floor(r / 2)) + (r % 2 ? "½" : ""),
          checked: entry.rating === r,
          onSelect: () => void app.updateEntry(game.id, { rating: r }, "Nota salva."),
        })),
        ...(entry.rating
          ? (["separator", { label: "Tirar nota", icon: Trash2, onSelect: () => void app.updateEntry(game.id, { rating: null }, "Nota removida.") }] as MenuEntry[])
          : []),
      ],
    },
    {
      label: entry.platform ? `Joguei no ${entry.platform}` : "Plataforma em que joguei",
      icon: Monitor,
      items: [
        ...[...new Set([...(entry.platform ? [entry.platform] : []), ...game.platforms])].map((name) => ({
          label: name,
          checked: entry.platform === name,
          onSelect: () =>
            void app.updateEntry(game.id, { platform: entry.platform === name ? null : name }, entry.platform === name ? "Plataforma removida." : "Plataforma salva."),
        })),
        "separator" as const,
        { label: "Outra plataforma…", onSelect: () => app.openEntry(game) },
      ],
    },
    { label: "Curtir", icon: Heart, checked: entry.liked, onSelect: () => void app.updateEntry(game.id, { liked: !entry.liked }) },
    { label: "Favorito no perfil", icon: Trophy, checked: favorite, onSelect: () => void app.toggleFavorite(game) },
    "separator",
    { label: "Registrar ou escrever review…", icon: PenLine, onSelect: () => app.openLog(game) },
    { label: "Editar horas, datas e notas…", icon: SlidersHorizontal, onSelect: () => app.openEntry(game) },
    {
      label: "Adicionar à lista",
      icon: ListPlus,
      items: [
        { label: "Nova lista…", icon: Plus, onSelect: () => router.push(`/listas/nova?jogo=${game.slug}`) },
        ...(app.library?.lists.length ? (["separator"] as const) : []),
        ...(app.library?.lists ?? []).map((list) => ({ label: list.title, onSelect: () => void app.addGameToList(game, list) })),
      ],
    },
    "separator",
    ...navigation,
  ];
}

export function Poster({ game, eager }: { game: GameCard; eager?: boolean }) {
  const { entryOf } = useApp();
  const menu = useGameMenu(game);
  const { status } = entryOf(game.id);
  const [near, setNear] = useState(false);
  const title = [game.name, year(game.releaseDate) && `(${year(game.releaseDate)})`].filter(Boolean).join(" ");
  return (
    <ContextArea entries={menu}>
      <div className="group/poster relative">
        <Link
          href={`/jogo/${game.slug}`}
          title={title}
          // Com o ponteiro em cima, a página já vem pronta antes do clique.
          prefetch={near ? true : undefined}
          onPointerEnter={() => setNear(true)}
          onFocus={() => setNear(true)}
          className="block rounded-[4px]"
        >
          <Cover game={game} eager={eager} />
          <span className="pointer-events-none absolute inset-0 rounded-[4px] border-[3px] border-transparent transition-colors group-hover/poster:border-[#00e054]" />
        </Link>
        {status && (
          <span
            title={STATUS[status].label}
            className="absolute bottom-1.5 left-1.5 size-3 rounded-full border-2 border-[#14181c]"
            style={{ background: STATUS[status].color }}
          >
            <span className="sr-only">Na sua conta: {STATUS[status].label}</span>
          </span>
        )}
        <MenuButton
          entries={menu}
          label={`Opções de ${game.name}`}
          className="absolute right-1.5 bottom-1.5 rounded bg-[#14181c]/90 p-1 text-white opacity-0 transition-opacity group-hover/poster:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"
        />
      </div>
    </ContextArea>
  );
}
