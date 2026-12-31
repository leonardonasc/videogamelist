"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { GoogleButton, googleMessage } from "./google";
import { PasswordInput } from "./password-input";

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  INVALID_USERNAME_OR_PASSWORD: "Usuário ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail.",
  USERNAME_IS_ALREADY_TAKEN: "Esse nome de usuário já está em uso.",
  USERNAME_IS_INVALID: "O nome de usuário só aceita letras, números e _.",
  INVALID_USERNAME: "O nome de usuário só aceita letras, números e _.",
  USERNAME_TOO_SHORT: "O nome de usuário precisa de pelo menos 3 caracteres.",
  USERNAME_TOO_LONG: "O nome de usuário pode ter até 20 caracteres.",
  INVALID_EMAIL: "E-mail inválido.",
  PASSWORD_TOO_SHORT: "A senha precisa de pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha pode ter até 128 caracteres.",
  INVALID_PASSWORD: "A senha atual está incorreta.",
};

export const PASSWORD_MISMATCH = "As senhas não são iguais.";

export function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return "Muitas tentativas. Espere um minuto e tente de novo.";
  return MESSAGES[error.code ?? ""] ?? "Não foi possível concluir. Tente de novo.";
}

/** Só aceita caminhos internos, para o "voltar" não levar a outro site. */
export const safePath = (path?: string) => (path && /^\/(?![/\\])/.test(path) ? path : "/");

export function AuthForm({ mode, back, google, problem }: { mode: "login" | "signup"; back?: string; /** Entrada pelo Google configurada. */ google: boolean; /** Erro que o Google devolveu. */ problem?: string }) {
  const [error, setError] = useState<string | null>(problem ? googleMessage(problem) : null);
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const password = String(form.get("password"));
    if (signup && password !== form.get("confirm")) {
      setError(PASSWORD_MISMATCH);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error } = signup
        ? await authClient.signUp.email({ email: text("email"), password, name: text("username"), username: text("username") })
        : text("login").includes("@")
          ? await authClient.signIn.email({ email: text("login"), password })
          : await authClient.signIn.username({ username: text("login"), password });
      if (!error) {
        window.location.assign(safePath(back));
        return;
      }
      setError(authMessage(error));
    } catch {
      setError("Sem conexão com o servidor. Tente de novo.");
    }
    setBusy(false);
  }

  const other = `${signup ? "/entrar" : "/cadastro"}${back ? `?voltar=${encodeURIComponent(back)}` : ""}`;
  return (
    <div className="mx-auto mt-12 w-full max-w-sm px-4">
      <h1 className="mb-6 font-serif text-3xl font-bold text-ink">{signup ? "Criar conta" : "Entrar"}</h1>
      <form onSubmit={submit} className="space-y-4">
        {signup ? (
          <>
            <div>
              <label htmlFor="email" className="label">E-mail</label>
              <input id="email" name="email" type="email" required autoComplete="email" className="field" />
            </div>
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
                className="field"
              />
              <p className="mt-1 text-sm text-mute">Letras, números e _. Vira o endereço do seu perfil.</p>
            </div>
          </>
        ) : (
          <div>
            <label htmlFor="login" className="label">E-mail ou nome de usuário</label>
            <input id="login" name="login" required autoComplete="username" autoCapitalize="none" className="field" />
          </div>
        )}
        <div>
          <label htmlFor="password" className="label">Senha</label>
          <PasswordInput
            id="password"
            name="password"
            required
            minLength={signup ? 8 : undefined}
            maxLength={128}
            autoComplete={signup ? "new-password" : "current-password"}
          />
          {signup && <p className="mt-1 text-sm text-mute">Pelo menos 8 caracteres.</p>}
        </div>
        {signup && (
          <div>
            <label htmlFor="confirm" className="label">Confirmar senha</label>
            <PasswordInput id="confirm" name="confirm" required maxLength={128} autoComplete="new-password" />
          </div>
        )}
        {error && <p role="alert" className="text-[15px] text-red">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-green h-10 w-full">
          {busy ? "Aguarde…" : signup ? "Criar conta" : "Entrar"}
        </button>
      </form>
      {google && (
        <>
          <p aria-hidden className="my-4 flex items-center gap-3 text-sm text-mute before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">ou</p>
          <GoogleButton back={safePath(back)} page={signup ? "/cadastro" : "/entrar"} />
        </>
      )}
      <p className="mt-5 text-[15px]">
        {signup ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link href={other} className="link font-semibold">{signup ? "Entrar" : "Criar conta"}</Link>
      </p>
    </div>
  );
}
