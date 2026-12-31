import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FavoritesEditor, PasswordForm, ProfileForm } from "@/components/settings";
import { PageTitle, Section } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { getFavorites, getUser } from "@/server/queries";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const [profile, favorites] = await Promise.all([getUser(viewer.username), getFavorites(viewer.id)]);
  if (!profile) notFound();
  const { id, name, username, image, bio, location, website } = profile;
  return (
    <div className="wrap max-w-[680px]">
      <PageTitle>Configurações</PageTitle>
      <Section title="Perfil"><ProfileForm profile={{ id, name, username, image, bio, location, website }} /></Section>
      <Section title="Jogos favoritos">
        <p className="mb-4 text-[15px]">Até quatro jogos em destaque no seu perfil. O primeiro também vira a imagem de fundo.</p>
        <FavoritesEditor initial={favorites.map((f) => f.game)} />
      </Section>
      <Section title="Senha"><PasswordForm /></Section>
    </div>
  );
}
