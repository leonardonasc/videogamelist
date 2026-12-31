import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GoogleButton, GoogleProblem } from "@/components/google";
import { first } from "@/components/ui";
import { safePath } from "@/lib/shared";
import { getViewer, googleEnabled } from "@/server/auth";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: PageProps<"/entrar">) {
  if (await getViewer()) redirect("/");
  const params = await searchParams;
  const error = first(params.error);
  return (
    <div className="mx-auto mt-16 w-full max-w-sm px-4">
      <h1 className="mb-2 font-serif text-3xl font-bold text-ink">Entrar</h1>
      <p className="mb-6 text-[15px]">Use sua conta do Google. Se for a primeira vez, sua conta aqui é criada na hora.</p>
      {error && <GoogleProblem code={error} />}
      {googleEnabled ? (
        <GoogleButton back={safePath(first(params.voltar))} />
      ) : (
        <p className="text-[15px] text-orange">A entrada pelo Google ainda não foi configurada neste site.</p>
      )}
      <p className="mt-4 text-sm text-mute">Seu nome, foto e e-mail do Google não aparecem no perfil.</p>
    </div>
  );
}
