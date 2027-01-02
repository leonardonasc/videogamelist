import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FavoritesEditor, ProfileForm } from "@/components/settings";
import { BannerButton } from "@/components/banner";
import { GooglePanel } from "@/components/google";
import { ClearGames, ManageGames } from "@/components/manage-games";
import { ColorButton } from "@/components/profile-color";
import { SteamPanel } from "@/components/steam";
import { first, PageTitle, Section } from "@/components/ui";
import { getSteamAccount } from "@/server/achievements";
import { getSignInMethods, googleEnabled, requireViewer } from "@/server/auth";
import { getFavorites, getUser } from "@/server/queries";
import { countPending, steamEnabled } from "@/server/steam";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage({ searchParams }: PageProps<"/configuracoes">) {
  const viewer = await requireViewer();
  const [profile, favorites, steam, query, unread, methods] = await Promise.all([
    getUser(viewer.username),
    getFavorites(viewer.id),
    getSteamAccount(viewer.id),
    searchParams,
    countPending(viewer.id),
    getSignInMethods(viewer.id),
  ]);
  if (!profile) notFound();
  const { id, name, username, image, bio, location, website } = profile;
  return (
    <div className="wrap max-w-[680px]">
      <PageTitle>Configurações</PageTitle>
      <Section title="Perfil"><ProfileForm profile={{ id, name, username, image, bio, location, website }} /></Section>
      <Section title="Banner">
        <p className="mb-4 text-[15px]">
          {profile.banner ? <>Seu perfil usa a arte de <span className="text-ink">{profile.banner.gameName}</span>.</> : "Coloque no topo do perfil a arte de um dos seus jogos."}
        </p>
        <BannerButton current={profile.banner} className="btn" />
      </Section>
      <Section title="Cor do perfil">
        <p className="mb-4 text-[15px]">Todo mundo que abrir seu perfil vê as páginas dele nessa cor.</p>
        <ColorButton current={profile.color} label="Escolher cor" className="btn" />
      </Section>
      <div id="steam" className="scroll-mt-20">
        <Section title="Steam"><SteamPanel account={steam} unread={unread} enabled={steamEnabled} result={first(query.steam)} /></Section>
      </div>
      <Section title="Jogos na conta">
        <p className="mb-4 text-[15px]">Tire vários jogos de uma vez, ou traga de volta os da Steam que você escondeu. O que é removido não volta na próxima sincronização.</p>
        <div className="flex flex-wrap gap-2">
          <ManageGames />
          <ClearGames steam={!!steam} />
        </div>
      </Section>
      <Section title="Jogos favoritos">
        <p className="mb-4 text-[15px]">Até quatro jogos em destaque no seu perfil. Sem banner, a arte do primeiro aparece no fundo.</p>
        <FavoritesEditor key={favorites.map((f) => f.game.id).join()} initial={favorites.map((f) => f.game)} />
      </Section>
      <div id="google" className="scroll-mt-20">
        <Section title="Entrada no site">
          <GooglePanel linked={methods.google} enabled={googleEnabled} error={first(query.error)} />
        </Section>
      </div>
    </div>
  );
}
