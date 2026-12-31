import Link from "next/link";
import type { Viewer } from "@/server/auth";
import { Bell, NavLinks, SearchBox, TabBar, ThemeToggle, UserMenu } from "./header-client";

const bar = "sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur";
const row = "mx-auto flex h-14 w-full max-w-[1200px] items-center gap-2 px-4";

function Wordmark() {
  return (
    <Link href="/" className="mr-3 shrink-0 text-lg font-extrabold tracking-tight text-ink">
      videogamelist
    </Link>
  );
}

export function HeaderSkeleton() {
  return (
    <header className={bar}>
      <div className={row}>
        <Wordmark />
      </div>
    </header>
  );
}

export function Header({ viewer }: { viewer: Viewer | null }) {
  return (
    <>
      <header className={bar}>
        <div className={row}>
          <Wordmark />
          <NavLinks viewer={viewer} />
          <div className="ml-auto flex items-center gap-1">
            <SearchBox viewer={viewer} />
            <ThemeToggle />
            {viewer ? (
              <>
                <Bell />
                <UserMenu viewer={viewer} />
              </>
            ) : (
              <>
                <Link href="/entrar" className="btn ml-1 md:bg-transparent md:text-text md:hover:text-ink">Entrar</Link>
                <Link href="/cadastro" className="btn btn-green hidden md:inline-flex">Criar conta</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <TabBar viewer={viewer} />
    </>
  );
}
