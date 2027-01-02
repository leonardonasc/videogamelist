"use client";

import { AlertDialog } from "radix-ui";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Toaster, toast } from "sonner";
import { MAX_FAVORITES, type GameCard, today } from "@/lib/shared";
import { addToList, removeGames, type Result, setEntry, setFavorites } from "@/server/actions";
import type { Viewer } from "@/server/auth";
import type { MyLibrary } from "@/server/queries";
import { EntryDialog } from "./entry-dialog";
import { LogDialog, type LogDraft } from "./log-dialog";
import { SteamAutoSync } from "./steam";

export type MyEntry = MyLibrary["entries"][string];
const NO_ENTRY: MyEntry = { status: null, rating: null, liked: false, platform: null, hours: null };
type Confirmation = { title: string; description: string; action: string };

type AppContext = {
  viewer: Viewer | null;
  library: MyLibrary | null;
  entryOf: (gameId: number) => MyEntry;
  /** Devolve false se não conseguiu carregar. */
  reload: () => Promise<boolean>;
  setUnread: (unread: number) => void;
  updateEntry: (gameId: number, patch: Partial<MyEntry>, message?: string) => Promise<void>;
  removeGame: (game: GameCard) => Promise<void>;
  toggleFavorite: (game: GameCard) => Promise<void>;
  reorderFavorites: (gameIds: number[]) => Promise<void>;
  addGameToList: (game: GameCard, list: { id: number; title: string }) => Promise<void>;
  openLog: (game: GameCard, draft?: LogDraft) => void;
  openEntry: (game: GameCard) => void;
  confirm: (c: Confirmation) => Promise<boolean>;
};

const Context = createContext<AppContext | null>(null);

const noChange = () => () => {};

export function useApp(): AppContext {
  const value = useContext(Context);
  // Partes que chegam por streaming hidratam depois da coleção carregar: na primeira pintura
  // elas precisam mostrar o mesmo que o servidor, que não conhece a coleção.
  const hydrated = useSyncExternalStore(noChange, () => true, () => false);
  if (!value) throw new Error("useApp precisa estar dentro de <Providers>");
  return hydrated ? value : { ...value, library: null, entryOf: () => NO_ENTRY };
}

/** Mostra o resultado de uma server action e diz se deu certo. */
export async function report(action: Promise<Result<object>>, success?: string) {
  try {
    const result = await action;
    if (!result.ok) toast.error(result.error);
    else if (success) toast.success(success);
    return result.ok;
  } catch {
    toast.error("Sem conexão com o servidor. Tente de novo.");
    return false;
  }
}

export function Providers({ viewer, children }: { viewer: Viewer | null; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [library, setLibrary] = useState<MyLibrary | null>(null);
  const [log, setLog] = useState<{ game: GameCard; draft?: LogDraft } | null>(null);
  const [entryGame, setEntryGame] = useState<GameCard | null>(null);
  const [question, setQuestion] = useState<Confirmation | null>(null);
  const answer = useRef<(ok: boolean) => void>(() => {});
  const viewerId = viewer?.id;

  const reload = useCallback(async () => {
    if (!viewerId) return false;
    try {
      const res = await fetch("/api/me");
      if (res.ok) setLibrary(await res.json());
      return res.ok;
    } catch {
      // Sem rede: os menus continuam com o último estado conhecido.
      return false;
    }
  }, [viewerId]);

  const setUnread = useCallback((unread: number) => setLibrary((l) => l && { ...l, unread }), []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial a partir do servidor
    void reload();
  }, [reload]);

  // Notificações novas: a cada minuto e ao voltar para a aba.
  useEffect(() => {
    if (!viewerId) return;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/me?unread");
        if (res.ok) setUnread((await res.json()).unread);
      } catch {}
    };
    const timer = setInterval(poll, 60_000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [viewerId, setUnread]);

  const ask = useCallback(
    (c: Confirmation) =>
      new Promise<boolean>((resolve) => {
        answer.current = resolve;
        setQuestion(c);
      }),
    [],
  );

  const value = useMemo<AppContext>(() => {
    const entryOf = (gameId: number) => library?.entries[gameId] ?? NO_ENTRY;
    const mustLogin = () => {
      if (viewer) return false;
      router.push(`/entrar?voltar=${encodeURIComponent(pathname)}`);
      return true;
    };
    return {
      viewer,
      library,
      entryOf,
      reload,
      setUnread,
      async updateEntry(gameId, patch, message) {
        if (mustLogin()) return;
        setLibrary((l) => l && { ...l, entries: { ...l.entries, [gameId]: { ...(l.entries[gameId] ?? NO_ENTRY), ...patch } } });
        if (!(await report(setEntry({ gameId, today: today(), ...patch }), message))) await reload();
      },
      async removeGame(game) {
        if (mustLogin()) return;
        const sure = await ask({
          title: `Remover ${game.name}?`,
          description: "Sai da sua conta com nota, horas, datas e conquistas, e a Steam não traz de volta. Suas reviews continuam.",
          action: "Remover",
        });
        if (!sure) return;
        setLibrary((l) => {
          if (!l) return l;
          const entries = { ...l.entries };
          delete entries[game.id];
          return { ...l, entries, favorites: l.favorites.filter((f) => f !== game.id), platinums: l.platinums.filter((p) => p !== game.id) };
        });
        if (!(await report(removeGames([game.id]), `${game.name} saiu da sua conta.`))) await reload();
      },
      async toggleFavorite(game) {
        if (mustLogin() || !library) return;
        const has = library.favorites.includes(game.id);
        if (!has && library.favorites.length >= MAX_FAVORITES) {
          toast.error(`Você já tem ${MAX_FAVORITES} favoritos. Tire um para colocar ${game.name}.`);
          return;
        }
        const favorites = has ? library.favorites.filter((f) => f !== game.id) : [...library.favorites, game.id];
        setLibrary((l) => l && { ...l, favorites });
        const message = has ? `${game.name} saiu dos favoritos.` : `${game.name} entrou nos favoritos.`;
        if (!(await report(setFavorites(favorites), message))) await reload();
      },
      async reorderFavorites(favorites) {
        setLibrary((l) => l && { ...l, favorites });
        if (!(await report(setFavorites(favorites)))) await reload();
      },
      async addGameToList(game, list) {
        await report(addToList({ listId: list.id, gameId: game.id }), `${game.name} adicionado a “${list.title}”.`);
      },
      openLog: (game, draft) => {
        if (mustLogin()) return;
        setLog({ game, draft });
        // O diálogo só abre com a coleção carregada; senão salvaria por cima do status e da curtida atuais.
        if (!library) {
          void reload().then((ok) => {
            if (ok) return;
            setLog(null);
            toast.error("Não foi possível carregar sua coleção. Tente de novo.");
          });
        }
      },
      openEntry: (game) => {
        if (!mustLogin()) setEntryGame(game);
      },
      confirm: ask,
    };
  }, [ask, viewer, library, reload, setUnread, router, pathname]);

  const close = (ok: boolean) => {
    answer.current(ok);
    setQuestion(null);
  };

  return (
    <Context.Provider value={value}>
      {children}
      <SteamAutoSync />
      {log && library && <LogDialog game={log.game} draft={log.draft} onClose={() => setLog(null)} />}
      {entryGame && <EntryDialog game={entryGame} onClose={() => setEntryGame(null)} />}
      <AlertDialog.Root open={!!question} onOpenChange={(open) => !open && close(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
          <AlertDialog.Content className="dialog fixed inset-0 z-50 m-auto h-fit w-[min(26rem,calc(100vw-2rem))] rounded-lg bg-panel p-5 shadow-2xl">
            <AlertDialog.Title className="text-lg font-semibold text-ink">{question?.title}</AlertDialog.Title>
            <AlertDialog.Description className="mt-1.5 text-[15px]">{question?.description}</AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel className="btn">Cancelar</AlertDialog.Cancel>
              <button type="button" className="btn btn-red" onClick={() => close(true)}>
                {question?.action}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <Toaster
        position="bottom-center"
        mobileOffset={{ bottom: 72 }}
        toastOptions={{ style: { background: "var(--c-raised)", color: "var(--c-ink)", border: "1px solid var(--c-line)" } }}
      />
    </Context.Provider>
  );
}
