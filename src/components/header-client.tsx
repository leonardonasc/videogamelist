"use client";

import { Bell as BellIcon, ChartColumn, CircleUserRound, Gamepad2, House, Library, List, ListPlus, Moon, Search, Settings, Sun, Target, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { authClient } from "@/lib/auth-client";
import type { Viewer } from "@/server/auth";
import { CommandPalette, type Shortcut } from "./command-palette";
import { MenuButton, type MenuEntry } from "./menu";
import { useApp } from "./providers";
import { Avatar } from "./user";

const iconButton = "relative rounded-md p-2 text-text hover:bg-raised hover:text-ink";

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function switchTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.theme = next;
  } catch {}
}

let running: ViewTransition | null = null;

/** Troca o tema com o novo se abrindo em círculo a partir de `from` (ou do alto da página). */
function toggleTheme(from?: Element) {
  const root = document.documentElement;
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return switchTheme();
  const box = from?.getBoundingClientRect();
  const [x, y] = box ? [box.left + box.width / 2, box.top + box.height / 2] : [innerWidth / 2, 0];
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.toggleAttribute("data-theme-changing", true);
  const transition = document.startViewTransition(switchTheme);
  running = transition;
  transition.ready
    .then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 450, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }))
    // Aba escondida ou outro clique no meio: o tema troca sem animação.
    .catch(() => {});
  void transition.finished.finally(() => {
    if (running === transition) root.removeAttribute("data-theme-changing");
  });
}

export function ThemeToggle() {
  const light = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const Icon = light ? Moon : Sun;
  return (
    <button type="button" onClick={(e) => toggleTheme(e.currentTarget)} aria-label={light ? "Usar tema escuro" : "Usar tema claro"} className={iconButton}>
      <Icon className="size-5" />
    </button>
  );
}

export function Bell() {
  const unread = useApp().library?.unread ?? 0;
  return (
    <Link href="/notificacoes" aria-label={unread ? `Notificações: ${unread} não lidas` : "Notificações"} className={iconButton}>
      <BellIcon className="size-5" />
      {unread > 0 && (
        <span className="absolute top-0.5 right-0 min-w-4 rounded-full bg-orange px-1 text-center text-[11px] leading-4 font-bold text-bg">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

const noChange = () => () => {};

export function SearchBox({ viewer }: { viewer: Viewer | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const mac = useSyncExternalStore(noChange, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        // Por cima de outra janela (uma review sendo escrita) a busca não abre.
        if (document.querySelector("[role=dialog]:not([data-palette]), [role=alertdialog]")) return;
        setOpen((o) => !o);
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !target?.closest("input, textarea, select, [contenteditable], [role=dialog]")) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = (path: string) => router.push(path);
  const base = viewer && `/u/${viewer.username}`;
  const shortcuts: Shortcut[] = [
    { label: "Início", icon: House, run: () => go("/") },
    ...(base
      ? [
          { label: "Meu perfil", icon: CircleUserRound, run: () => go(base) },
          { label: "Meus jogos", icon: Library, run: () => go(`${base}/jogos`) },
          { label: "Minhas missões", icon: Target, run: () => go(`${base}/missoes`) },
          { label: "Minhas conquistas", icon: Trophy, run: () => go(`${base}/conquistas`) },
          { label: "Minhas estatísticas", icon: ChartColumn, run: () => go(`${base}/estatisticas`) },
          { label: "Criar lista", icon: ListPlus, run: () => go("/listas/nova") },
        ]
      : [{ label: "Entrar", icon: CircleUserRound, run: () => go("/entrar") }]),
    ...LINKS.map(({ href, label, icon }) => ({ label, icon, run: () => go(href) })),
    ...(base ? [{ label: "Configurações", icon: Settings, run: () => go("/configuracoes") }] : []),
    { label: "Trocar tema", icon: Moon, run: () => toggleTheme() },
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Buscar" aria-keyshortcuts="Control+K Meta+K /"
        className={`${iconButton} lg:flex lg:w-60 lg:items-center lg:gap-2 lg:border lg:border-line lg:bg-bg lg:px-3 lg:py-1.5 lg:text-mute`}
      >
        <Search className="size-5 lg:size-4" />
        <span className="hidden flex-1 text-left text-sm lg:inline">Buscar</span>
        <kbd className="hidden rounded border border-line px-1.5 font-sans text-xs lg:inline">{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      {open && <CommandPalette shortcuts={shortcuts} go={go} onClose={() => setOpen(false)} />}
    </>
  );
}

function useAccountMenu(viewer: Viewer): MenuEntry[] {
  const router = useRouter();
  const base = `/u/${viewer.username}`;
  const go = (path: string) => () => router.push(path);
  return [
    { label: "Início", onSelect: go("/") },
    { label: "Perfil", onSelect: go(base) },
    { label: "Jogos", onSelect: go(`${base}/jogos`) },
    { label: "Reviews", onSelect: go(`${base}/reviews`) },
    { label: "Listas", onSelect: go(`${base}/listas`) },
    { label: "Curtidas", onSelect: go(`${base}/curtidas`) },
    { label: "Amigos", onSelect: go(`${base}/amigos`) },
    { label: "Conquistas", onSelect: go(`${base}/conquistas`) },
    { label: "Missões", onSelect: go(`${base}/missoes`) },
    { label: "Estatísticas", onSelect: go(`${base}/estatisticas`) },
    "separator",
    { label: "Configurações", onSelect: go("/configuracoes") },
    {
      label: "Sair",
      onSelect: async () => {
        await authClient.signOut();
        // Recarrega tudo para não sobrar dado da conta em memória.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      },
    },
  ];
}

export function UserMenu({ viewer }: { viewer: Viewer }) {
  return (
    <MenuButton entries={useAccountMenu(viewer)} label="Menu da conta" className="ml-1 rounded-full">
      <Avatar user={viewer} size={32} />
    </MenuButton>
  );
}

const LINKS = [
  { href: "/jogos", label: "Jogos", icon: Gamepad2 },
  { href: "/listas", label: "Listas", icon: List },
  { href: "/membros", label: "Membros", icon: Users },
];
const HOME = { href: "/", label: "Início", icon: House };

function useNav(viewer: Viewer | null) {
  const pathname = usePathname();
  const profile = viewer ? `/u/${viewer.username}` : "/entrar";
  const within = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  return { profile, within };
}

/** Links do topo, no computador. */
export function NavLinks({ viewer }: { viewer: Viewer | null }) {
  const { profile, within } = useNav(viewer);
  const links = viewer ? [HOME, ...LINKS, { href: profile, label: "Meu perfil", icon: CircleUserRound }] : LINKS;
  return (
    <nav aria-label="Principal" className="hidden h-full items-stretch gap-1 md:flex">
      {links.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={within(href) ? "page" : undefined}
          className={`flex items-center border-b-2 px-3 pt-0.5 text-[15px] font-medium ${within(href) ? "border-accent text-ink" : "border-transparent text-text hover:text-ink"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Barra de abas fixa embaixo, no celular. */
export function TabBar({ viewer }: { viewer: Viewer | null }) {
  const { profile, within } = useNav(viewer);
  const tabs = [HOME, ...LINKS, { href: profile, label: viewer ? "Perfil" : "Entrar", icon: CircleUserRound }];
  return (
    <nav aria-label="Abas" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={within(href) ? "page" : undefined}
          className={`flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${within(href) ? "font-semibold text-accent" : "text-text"}`}
        >
          <Icon className="size-5" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
