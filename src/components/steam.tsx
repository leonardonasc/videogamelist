"use client";

import { ExternalLink, Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { plural } from "@/lib/shared";
import { unlinkSteam } from "@/server/actions";
import { report, useApp } from "./providers";

type Step = { pending: number };

async function step(first: boolean): Promise<Step> {
  const res = await fetch(`/api/steam/sincronizar${first ? "?inicio" : ""}`, { method: "POST" });
  const data = (await res.json().catch(() => ({}))) as Partial<Step> & { error?: string };
  if (!res.ok || data.pending === undefined) throw new Error(data.error ?? "Não foi possível sincronizar. Tente de novo.");
  return { pending: data.pending };
}

// Uma sincronização por aba, comece ela sozinha ou pelo botão.
let running: Promise<void> | null = null;
type Status = { pending: number; error?: string };
const listeners = new Set<(status: Status) => void>();
const tell = (status: Status) => listeners.forEach((listener) => listener(status));
const messageOf = (e: unknown) => (e instanceof Error && !(e instanceof TypeError) ? e.message : "Sem conexão com o servidor. Tente de novo.");

export function runSync() {
  running ??= (async () => {
    let { pending } = await step(true);
    while (pending > 0) {
      tell({ pending });
      const next = await step(false);
      // Sem progresso, para: o que falta fica para a próxima.
      if (next.pending >= pending) break;
      pending = next.pending;
    }
    tell({ pending: 0 });
  })()
    .catch((e) => {
      tell({ pending: 0, error: messageOf(e) });
      throw e;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Lê a Steam de novo quando a cópia está velha, sem avisos: se falhar, o motivo fica só no painel das configurações. */
export function SteamAutoSync() {
  const { library, reload } = useApp();
  const router = useRouter();
  const stale = library?.steamStale ?? false;
  const tried = useRef(false);
  useEffect(() => {
    if (!stale || tried.current) return;
    tried.current = true;
    void runSync()
      // Mesmo sem conseguir ler as conquistas, os jogos e as horas já entraram.
      .catch(() => {})
      .then(() => reload())
      .then(() => router.refresh())
      .catch(() => {});
  }, [stale, reload, router]);
  return null;
}

type Account = { personaName: string; profileUrl: string; syncedAt: Date | null };

export const STEAM_PRIVACY = "https://steamcommunity.com/my/edit/settings";

const MESSAGES: Record<string, string> = {
  ocupada: "Essa conta Steam já está ligada a outro perfil, ou o seu já tem outra conta conectada.",
  falhou: "A Steam não confirmou o login. Tente conectar de novo.",
  desligada: "A conexão com a Steam ainda não foi configurada neste site.",
};

/** Com o perfil fechado, a pessoa conecta e as conquistas não aparecem: melhor avisar antes. */
function PrivacyNotice() {
  return (
    <div role="note" className="mt-4 flex gap-3 rounded-md border border-orange bg-orange/10 p-4">
      <Eye aria-hidden className="mt-0.5 size-5 shrink-0 text-orange" />
      <div className="min-w-0 text-[15px]">
        <p className="font-semibold text-ink">Deixe seu perfil da Steam público</p>
        <p className="mt-1">Sem isso, a Steam não libera suas conquistas e seus jogos podem não aparecer.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Abra a privacidade da Steam.</li>
          <li>Coloque <strong className="text-ink">Meu perfil</strong> e <strong className="text-ink">Detalhes dos jogos</strong> como <strong className="text-ink">Público</strong>.</li>
          <li>Volte aqui e conecte ou sincronize.</li>
        </ol>
        <a href={STEAM_PRIVACY} target="_blank" rel="noreferrer" className="btn mt-3">Abrir privacidade da Steam <ExternalLink aria-hidden className="size-4" /></a>
      </div>
    </div>
  );
}

export function SteamPanel({ account, unread = 0, enabled, result }: { account: Account | null; /** Jogos com conquistas por ler. */ unread?: number; enabled: boolean; result?: string }) {
  const app = useApp();
  const router = useRouter();
  const [{ pending, error }, setStatus] = useState<Status>({ pending: 0 });
  const [busy, setBusy] = useState(false);
  const problem = result && MESSAGES[result];

  useEffect(() => {
    listeners.add(setStatus);
    return () => void listeners.delete(setStatus);
  }, []);

  if (!account) {
    return (
      <div>
        {problem && <p role="alert" className="mb-4 rounded-md border border-line px-3 py-2 text-[15px] text-orange">{problem}</p>}
        <p className="text-[15px]">
          Traga da Steam as horas e as conquistas dos jogos que você já jogou. O login é feito na página da Steam: sua senha não passa por aqui.
        </p>
        {enabled ? (
          <>
            <PrivacyNotice />
            {/* Link comum: o destino é um redirecionamento para fora do site. */}
            <a href="/api/steam/entrar" className="btn btn-primary mt-4">Conectar com a Steam</a>
          </>
        ) : (
          <p className="mt-4 text-sm text-mute">
            {MESSAGES.desligada}
            {process.env.NODE_ENV === "development" && " Coloque a STEAM_API_KEY no arquivo .env e reinicie o npm run dev."}
          </p>
        )}
      </div>
    );
  }

  const sync = async () => {
    setBusy(true);
    try {
      await runSync();
      toast.success("Jogos e conquistas atualizados.");
    } catch (e) {
      toast.error(messageOf(e));
    }
    setBusy(false);
    await app.reload();
    router.refresh();
  };
  const unlink = async () => {
    const sure = await app.confirm({
      title: "Desconectar a Steam?",
      description: "As conquistas saem do seu perfil, junto com os jogos que só têm as horas importadas. O que tem status, nota ou review fica.",
      action: "Desconectar",
    });
    if (!sure) return;
    setBusy(true);
    if (await report(unlinkSteam(), "Steam desconectada.")) await app.reload();
    setBusy(false);
  };

  return (
    <div className="rounded-md bg-panel p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-52">
          <a href={account.profileUrl} target="_blank" rel="noreferrer" className="link block truncate font-semibold">{account.personaName}</a>
          <p role="status" className="text-sm text-mute">
            {pending
              ? `Lendo conquistas: ${pending === 1 ? "falta" : "faltam"} ${plural(pending, "jogo", "jogos")}.`
              : busy
                ? "Lendo seus jogos…"
                : account.syncedAt && unread
                  ? `${unread === 1 ? "Falta" : "Faltam"} ler as conquistas de ${plural(unread, "jogo", "jogos")}.`
                  : account.syncedAt
                  ? "Atualiza sozinha enquanto você usa o site."
                  : "Conectada. A primeira leitura pode levar alguns minutos."}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => void sync()} className={`btn ${account.syncedAt ? "" : "btn-primary"}`}>
            {busy ? "Sincronizando…" : "Sincronizar agora"}
          </button>
          <button type="button" disabled={busy} onClick={() => void unlink()} className="px-2 text-sm text-mute hover:text-red">Desconectar</button>
        </div>
      </div>
      {error && !busy && <p role="alert" className="mt-3 text-[15px] text-orange">{error}</p>}
      {/* Some quando as conquistas já foram lidas: aí a privacidade está certa. */}
      {!busy && !pending && (error || unread > 0 || !account.syncedAt) && <PrivacyNotice />}
    </div>
  );
}
