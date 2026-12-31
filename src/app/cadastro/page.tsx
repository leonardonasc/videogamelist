import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { first } from "@/components/ui";
import { getViewer, googleEnabled } from "@/server/auth";

export const metadata: Metadata = { title: "Criar conta" };

export default async function Page({ searchParams }: PageProps<"/cadastro">) {
  if (await getViewer()) redirect("/");
  const params = await searchParams;
  return <AuthForm mode="signup" back={first(params.voltar)} google={googleEnabled} problem={first(params.error)} />;
}
