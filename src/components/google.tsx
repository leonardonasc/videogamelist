"use client";

import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { unlinkGoogle } from "@/server/actions";
import { report, useApp } from "./providers";

const MESSAGES: Record<string, string> = {
  access_denied: "Você cancelou a entrada pelo Google.",
  account_not_linked: "Já existe uma conta com esse e-mail. Entre com a sua senha e vincule o Google em Configurações.",
  account_already_linked_to_different_user: "Esse Google já está vinculado a outra conta daqui.",
};
export const googleMessage = (code: string) => MESSAGES[code] ?? "O Google não confirmou a entrada. Tente de novo.";

function GoogleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-4.5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Leva para a página do Google. Se der certo, o navegador sai daqui. */
async function leave(request: Promise<{ error: { status?: number } | null }>) {
  try {
    const { error } = await request;
    if (!error) return true;
    toast.error(error.status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : "Não foi possível abrir o Google. Tente de novo.");
  } catch {
    toast.error("Sem conexão com o servidor. Tente de novo.");
  }
  return false;
}

/** Entra ou cria a conta. `back` já precisa ser um caminho deste site. */
export function GoogleButton({ back, page }: { back: string; page: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="btn h-10 w-full"
      onClick={async () => {
        setBusy(true);
        const voltar = `?voltar=${encodeURIComponent(back)}`;
        const left = await leave(authClient.signIn.social({ provider: "google", callbackURL: back, newUserCallbackURL: `/bem-vindo${voltar}`, errorCallbackURL: `${page}${voltar}` }));
        if (!left) setBusy(false);
      }}
    >
      <GoogleLogo /> {busy ? "Abrindo o Google…" : "Continuar com o Google"}
    </button>
  );
}

/** Vincular ou desvincular, nas configurações. */
export function GooglePanel({ linked, hasPassword, enabled, error }: { linked: boolean; hasPassword: boolean; enabled: boolean; error?: string }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);

  async function link() {
    setBusy(true);
    if (!(await leave(authClient.linkSocial({ provider: "google", callbackURL: "/configuracoes#google", errorCallbackURL: "/configuracoes" })))) setBusy(false);
  }
  async function unlink() {
    const sure = await app.confirm({ title: "Desvincular o Google?", description: "Você passa a entrar só com a senha.", action: "Desvincular" });
    if (!sure) return;
    setBusy(true);
    await report(unlinkGoogle(), "Google desvinculado.");
    setBusy(false);
  }

  return (
    <div>
      {error && <p role="alert" className="mb-4 rounded-md border border-line px-3 py-2 text-[15px] text-orange">{googleMessage(error)}</p>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md bg-panel p-4">
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex items-center gap-2 font-semibold text-ink"><GoogleLogo /> Google</p>
          <p className="mt-0.5 text-sm text-mute">
            {linked
              ? hasPassword ? "Vinculado. Você pode entrar com o Google ou com a senha." : "Vinculado. Para desvincular, crie uma senha antes."
              : enabled ? "Vincule para entrar sem digitar a senha." : "A entrada pelo Google ainda não foi configurada neste site."}
          </p>
        </div>
        {linked
          ? hasPassword && <button type="button" disabled={busy} onClick={() => void unlink()} className="btn">Desvincular</button>
          : enabled && <button type="button" disabled={busy} onClick={() => void link()} className="btn">{busy ? "Abrindo o Google…" : "Vincular Google"}</button>}
      </div>
    </div>
  );
}
