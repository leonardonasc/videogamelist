import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GameBackground, GameColors } from "@/components/game-theme";
import { GameTabs } from "@/components/tabs";
import { getGame } from "@/server/games";
import { getAchievements } from "@/server/steam";
import { getArtHue } from "@/server/theme";

async function Colors({ url }: { url: string }) {
  const hue = await getArtHue(url);
  return hue === null ? null : <GameColors color={{ hue, chroma: 100 }} />;
}

async function CountedTabs({ slug, gameId }: { slug: string; gameId: number }) {
  return <GameTabs slug={slug} achievements={(await getAchievements(gameId)).length} />;
}

/** Fundo, cores e abas: ficam no lugar enquanto a pessoa passa de uma aba para outra. */
export default async function GameLayout({ params, children }: LayoutProps<"/jogo/[slug]">) {
  const game = await getGame((await params).slug);
  if (!game) notFound();
  const art = game.backdropUrl ?? game.coverUrl;
  return (
    <>
      <GameBackground backdrop={game.backdropUrl} cover={game.coverUrl} />
      {art && <Suspense fallback={null}><Colors url={art} /></Suspense>}
      <div className={`mx-auto w-full max-w-[1046px] bg-bg/90 px-4 py-6 sm:rounded-lg sm:px-8 sm:py-8 ${game.backdropUrl ? "mt-28 sm:mt-52" : "sm:mt-8"}`}>
        {game.steamAppId ? (
          <Suspense fallback={<GameTabs slug={game.slug} achievements={null} />}><CountedTabs slug={game.slug} gameId={game.id} /></Suspense>
        ) : (
          <GameTabs slug={game.slug} />
        )}
        {children}
      </div>
    </>
  );
}
