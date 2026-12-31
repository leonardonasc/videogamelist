"use client";

import { Bell as BellIcon, Menu, Moon, Plus, Search, Sun } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { authClient } from "@/lib/auth-client";
import type { GameCard } from "@/lib/shared";
import type { Viewer } from "@/server/auth";
import { Dialog } from "./dialog";
import { GamePicker } from "./game-picker";
import { MenuButton, type MenuEntry } from "./menu";
import { useApp } from "./providers";
import { Avatar } from "./user";

const iconButton = "relative rounded p-2 hover:text-white";

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeToggle() {
  const light = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const toggle = () => {
    const next = light ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.theme = next;
    } catch {}
  };
  const Icon = light ? Moon : Sun;
  return (
    <button type="button" onClick={toggle} aria-label={light ? "Usar tema escuro" : "Usar tema claro"} className={iconButton}>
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
        <span className="absolute top-0.5 right-0 min-w-4 rounded-full bg-[#ff9010] px-1 text-center text-[11px] leading-4 font-bold text-[#14181c]">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

export function LogButton() {
  const { openLog } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-green ml-1 h-8 px-2.5" aria-label="Registrar jogo">
        <Plus className="size-4" strokeWidth={3} />
        <span className="hidden sm:inline">Registrar</span>
      </button>
      {open && (
        <Dialog title="Registrar um jogo" onClose={() => setOpen(false)}>
          <GamePicker
            autoFocus
            onPick={(game) => {
              setOpen(false);
              openLog(game);
            }}
          />
        </Dialog>
      )}
    </>
  );
}

export function SearchBox() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable], [role=dialog]");
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = (path: string) => {
    setOpen(false);
    router.push(path);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Buscar jogos" title="Buscar jogos ( / )" className={iconButton}>
        <Search className="size-5" />
      </button>
      {open && (
        <Dialog title="Buscar jogos" onClose={() => setOpen(false)}>
          <GamePicker
            autoFocus
            onPick={(game: GameCard) => go(`/jogo/${game.slug}`)}
            onSubmit={(query) => go(`/jogos?q=${encodeURIComponent(query)}`)}
          />
        </Dialog>
      )}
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
    { label: "Diário", onSelect: go(`${base}/diario`) },
    { label: "Reviews", onSelect: go(`${base}/reviews`) },
    { label: "Listas", onSelect: go(`${base}/listas`) },
    { label: "Curtidas", onSelect: go(`${base}/curtidas`) },
    { label: "Amigos", onSelect: go(`${base}/amigos`) },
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
    <MenuButton entries={useAccountMenu(viewer)} label="Menu da conta" className="flex items-center gap-2 rounded hover:text-white">
      <Avatar user={viewer} size={26} />
      <span className="max-w-32 truncate">{viewer.name}</span>
    </MenuButton>
  );
}

export function MobileMenu({ viewer }: { viewer: Viewer | null }) {
  return viewer ? <MobileAccount viewer={viewer} /> : <MobileLinks extra={[["Entrar", "/entrar"], ["Criar conta", "/cadastro"]]} />;
}

function MobileAccount({ viewer }: { viewer: Viewer }) {
  return <MobileLinks after={useAccountMenu(viewer)} />;
}

function MobileLinks({ extra = [], after = [] }: { extra?: [string, string][]; after?: MenuEntry[] }) {
  const router = useRouter();
  const links: [string, string][] = [...extra, ["Jogos", "/jogos"], ["Listas", "/listas"], ["Membros", "/membros"]];
  const entries: MenuEntry[] = links.map(([label, href]) => ({
    label: after.length && label !== "Membros" ? `Explorar ${label.toLowerCase()}` : label,
    onSelect: () => router.push(href),
  }));
  return (
    <MenuButton entries={after.length ? [...entries, "separator", ...after] : entries} label="Menu" className={`${iconButton} md:hidden`}>
      <Menu className="size-5" />
    </MenuButton>
  );
}
