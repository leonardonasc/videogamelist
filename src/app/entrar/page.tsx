import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { first } from "@/components/ui";
import { getViewer, googleEnabled } from "@/server/auth";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: PageProps<"/entrar">) {
  if (await getViewer()) redirect("/");
  const params = await searchParams;
  return <AuthForm mode="login" back={first(params.voltar)} google={googleEnabled} problem={first(params.error)} />;
}
