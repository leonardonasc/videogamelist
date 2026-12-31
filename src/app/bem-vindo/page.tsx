import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { first } from "@/components/ui";
import { UsernameForm } from "@/components/username-form";
import { canChooseUsername, requireViewer } from "@/server/auth";

export const metadata: Metadata = { title: "Escolha seu nome de usuário" };

export default async function WelcomePage({ searchParams }: PageProps<"/bem-vindo">) {
  const viewer = await requireViewer();
  if (!(await canChooseUsername(viewer.id))) redirect("/");
  return <UsernameForm current={viewer.username} back={first((await searchParams).voltar)} />;
}
