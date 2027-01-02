"use client";

import { useState } from "react";
import { safePath } from "@/lib/shared";
import { chooseUsername } from "@/server/actions";

/** Última etapa de quem criou a conta pelo Google. */
export function UsernameForm({ current, back }: { current: string; back?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await chooseUsername(String(new FormData(e.currentTarget).get("username")));
      if (result.ok) {
        window.location.assign(safePath(back));
        return;
      }
      setError(result.error);
    } catch {
      setError("Sem conexão com o servidor. Tente de novo.");
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto mt-12 w-full max-w-sm px-4">
      <h1 className="mb-2 font-serif text-3xl font-bold text-ink">Sua conta está pronta</h1>
      <p className="mb-6 text-[15px]">Escolha como você vai aparecer para os outros.</p>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="username" className="label">Nome de usuário</label>
          <input
            id="username"
            name="username"
            required
            minLength={3}
            maxLength={20}
            pattern="[a-zA-Z0-9_]+"
            title="Letras, números e _"
            autoComplete="username"
            autoCapitalize="none"
            defaultValue={current}
            className="field"
          />
          <p className="mt-1 text-sm text-mute">Letras, números e _. Vira o endereço do seu perfil e não muda depois.</p>
        </div>
        {error && <p role="alert" className="text-[15px] text-red">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary h-10 w-full">{busy ? "Aguarde…" : "Continuar"}</button>
      </form>
    </div>
  );
}
