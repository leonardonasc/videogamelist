import "server-only";
import { eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { type Game, games } from "@/db/schema";
import type { GameCard } from "@/lib/shared";
import { type BrowseParams, type ExternalGame, provider, providerFor } from "./providers";

const STALE_AFTER = 7 * 24 * 60 * 60 * 1000;

export const gameCard = {
  id: games.id,
  slug: games.slug,
  name: games.name,
  coverUrl: games.coverUrl,
  releaseDate: games.releaseDate,
};

/** Grava (ou atualiza) os jogos vindos da API e devolve na mesma ordem, já com id local. */
async function saveGames(external: ExternalGame[]): Promise<GameCard[]> {
  const unique = [...new Map(external.map((g) => [g.externalId, g])).values()];
  if (!unique.length) return [];
  const excluded = (column: string) => sql.raw(`excluded.${column}`);
  const rows = await db
    .insert(games)
    // Ordem fixa evita deadlock entre buscas simultâneas que gravam os mesmos jogos.
    .values([...unique].sort((a, b) => a.externalId - b.externalId))
    .onConflictDoUpdate({
      target: [games.source, games.externalId],
      // O slug não muda, para não quebrar links já compartilhados.
      set: {
        name: excluded("name"),
        summary: excluded("summary"),
        releaseDate: excluded("release_date"),
        coverUrl: excluded("cover_url"),
        backdropUrl: excluded("backdrop_url"),
        genres: excluded("genres"),
        platforms: excluded("platforms"),
        developers: excluded("developers"),
        publishers: excluded("publishers"),
        screenshots: excluded("screenshots"),
        externalScore: excluded("external_score"),
        fetchedAt: sql`now()`,
      },
    })
    .returning({ ...gameCard, externalId: games.externalId });
  const byExternal = new Map(rows.map(({ externalId, ...card }) => [externalId, card]));
  return unique.flatMap((g) => byExternal.get(g.externalId) ?? []);
}

async function browseCached(params: BrowseParams, limit?: number): Promise<GameCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return saveGames(await provider.browse(params, limit));
}

/** Consulta o catálogo. `error` indica que a API falhou, o que é diferente de não achar nada. */
export async function browseGames(params: BrowseParams, limit?: number): Promise<{ games: GameCard[]; error: boolean }> {
  try {
    return { games: await browseCached(params, limit), error: false };
  } catch (e) {
    console.error("[catálogo]", e instanceof Error ? e.message : e);
    return { games: [], error: true };
  }
}

export async function getGame(slug: string): Promise<Game | null> {
  "use cache";
  cacheLife("hours");
  const [game] = await db.select().from(games).where(eq(games.slug, slug));
  if (!game) {
    cacheLife("seconds");
    return null;
  }
  if (Date.now() - game.fetchedAt.getTime() < STALE_AFTER) return game;
  try {
    const fresh = await providerFor(game.source).get(game.externalId);
    if (fresh) {
      await saveGames([fresh]);
      const [updated] = await db.select().from(games).where(eq(games.id, game.id));
      return updated ?? game;
    }
  } catch (e) {
    // API fora do ar: a cópia do banco continua servindo.
    console.error("[jogo]", e instanceof Error ? e.message : e);
  }
  return game;
}
