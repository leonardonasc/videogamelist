import Link from "next/link";
import type { Viewer } from "@/server/auth";
import { Bell, LogButton, MobileMenu, SearchBox, ThemeToggle, UserMenu } from "./header-client";

export const NAV = [
  { href: "/jogos", label: "Jogos" },
  { href: "/listas", label: "Listas" },
  { href: "/membros", label: "Membros" },
];

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2 text-white">
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path d="M8 1.5h8v7H8z" fill="#ff9010" />
        <path d="M1.500 8h7v8h-7z" fill="#00e054" />
        <path d="M15.500 8h7v8h-7z" fill="#40bcf4" />
        <path d="M8 15.500h8v7H8z" fill="#fff" />
      </svg>
      <span className="text-xl font-extrabold tracking-tight">videogamelist</span>
    </Link>
  );
}

// O cabeçalho fica escuro nos dois temas, como no Letterboxd.
const shell = "relative z-30 border-b border-white/5 bg-[#14181c] text-[#a3b4c4] light:bg-[#1f262e]";

export function HeaderSkeleton() {
  return (
    <header className={shell}>
      <div className="wrap flex h-16 items-center">
        <Logo />
      </div>
    </header>
  );
}

export function Header({ viewer }: { viewer: Viewer | null }) {
  return (
    <header className={shell}>
      <div className="wrap flex h-16 items-center gap-4">
        <Logo />
        <nav aria-label="Principal" className="ml-auto hidden items-center gap-5 text-sm font-semibold md:flex">
          {viewer ? (
            <UserMenu viewer={viewer} />
          ) : (
            <>
              <Link href="/entrar" className="hover:text-white">Entrar</Link>
              <Link href="/cadastro" className="hover:text-white">Criar conta</Link>
            </>
          )}
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-white">{item.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <SearchBox />
          <ThemeToggle />
          {viewer && <Bell />}
          {viewer && <LogButton />}
          <MobileMenu viewer={viewer} />
        </div>
      </div>
    </header>
  );
}
