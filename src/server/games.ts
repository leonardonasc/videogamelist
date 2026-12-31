import "server-only";
import { and, arrayContains, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { type Game, games } from "@/db/schema";
import { type GameCard, normalize } from "@/lib/shared";
import { type BrowseParams, type ExternalGame } from "./external";
import { fetchGame, provider, STALE_AFTER } from "./providers";
import { wikidataPlatforms, wikidataSummary } from "./wikidata";

export const gameCard = {
  id: games.id,
  slug: games.slug,
  name: games.name,
  coverUrl: games.coverUrl,
  releaseDate: games.releaseDate,
  platforms: games.platforms,
};
export const toCard = ({ id, slug, name, coverUrl, releaseDate, platforms }: Game): GameCard => ({ id, slug, name, coverUrl, releaseDate, platforms });

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");
const excluded = (column: string) => sql.raw(`excluded.${column}`);

/** Grava os jogos que vieram da API e devolve todos na mesma ordem, já com id local. */
export async function saveGames(external: ExternalGame[]): Promise<GameCard[]> {
  const key = (g: { source: string; externalId: number }) => `${g.source}:${g.externalId}`;
  const cards = new Map<string, GameCard>();
  const fresh = new Map<string, ExternalGame>();
  for (const g of external) {
    if (g.id) cards.set(key(g), toCard(g as Game));
    else fresh.set(key(g), g);
  }
  if (fresh.size) {
    const rows = await db
      .insert(games)
      // Ordem fixa evita deadlock entre buscas simultâneas que gravam os mesmos jogos.
      .values([...fresh.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, g]) => g))
      .onConflictDoUpdate({
        target: [games.source, games.externalId],
        // O slug não muda, para não quebrar links já compartilhados.
        set: {
          name: excluded("name"),
          summary: sql`coalesce(excluded.summary, ${games.summary})`,
          releaseDate: excluded("release_date"),
          coverUrl: sql`coalesce(excluded.cover_url, ${games.coverUrl})`,
          backdropUrl: excluded("backdrop_url"),
          genres: excluded("genres"),
          // A Steam só conhece PC: os consoles somados pelo Wikidata não podem se perder.
          platforms: sql`case when excluded.source = 'steam' then array(
            select p from unnest(${games.platforms} || excluded.platforms) with ordinality as t(p, n) group by p order by min(n)
          ) else excluded.platforms end`,
          developers: excluded("developers"),
          publishers: excluded("publishers"),
          screenshots: excluded("screenshots"),
          externalScore: excluded("external_score"),
          steamAppId: sql`coalesce(excluded.steam_app_id, ${games.steamAppId})`,
          fetchedAt: excluded("fetched_at"),
        },
      })
      .returning({ ...gameCard, source: games.source, externalId: games.externalId });
    for (const { source, externalId, ...card } of rows) cards.set(key({ source, externalId }), card);
  }
  return [...new Set(external.map(key))].flatMap((k) => cards.get(k) ?? []);
}

/** `scores`: porcentagem de análises positivas na Steam, por id do jogo. */
type Browsed = { games: GameCard[]; scores: Record<number, number>; more: boolean; partial?: boolean };

async function browseCached(params: BrowseParams, limit?: number): Promise<Browsed> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { games, more, partial } = await provider.browse(params, limit);
  if (partial) cacheLife("minutes");
  const cards = await saveGames(games);
  return { games: cards, scores: await steamScores(cards), more, partial };
}

async function steamScores(cards: GameCard[]): Promise<Record<number, number>> {
  if (!cards.length) return {};
  const rows = await db
    .select({ id: games.id, score: games.externalScore })
    .from(games)
    .where(and(inArray(games.id, cards.map((c) => c.id)), eq(games.source, "steam"), isNotNull(games.externalScore)));
  return Object.fromEntries(rows.map((r) => [r.id, r.score!]));
}

/** Consulta o catálogo. `error` indica que a API falhou, o que é diferente de não achar nada. */
export async function browseGames(params: BrowseParams, limit?: number): Promise<Browsed & { error: boolean }> {
  try {
    const result = await browseCached(params, limit);
    // Vazio com uma fonte fora do ar não significa que o jogo não existe.
    return { ...result, error: !!result.partial && !result.games.length };
  } catch (e) {
    console.error("[catálogo]", e instanceof Error ? e.message : e);
    return { games: [], scores: {}, more: false, error: true };
  }
}

async function quickCached(query: string, limit: number): Promise<GameCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return saveGames((await provider.quick?.(query, limit)) ?? []);
}

/** A parte mais rápida do catálogo externo. Se falhar, a busca completa é que avisa. */
export const quickGames = (query: string, limit: number) => quickCached(query, limit).catch(() => []);

/** Jogos já conhecidos com esse nome: responde na hora, enquanto o catálogo externo é consultado. */
export async function searchKnownGames(query: string, limit = 8): Promise<GameCard[]> {
  const term = escapeLike(query);
  return db
    .select(gameCard)
    .from(games)
    .where(sql`${games.name} ilike ${`%${term}%`}`)
    .orderBy(sql`${games.name} ilike ${term} desc`, sql`${games.name} ilike ${`${term}%`} desc`, sql`length(${games.name})`)
    .limit(limit);
}

/* ---------- empresas ---------- */

/** Jogos já conhecidos que a empresa fez ou publicou. */
export async function getKnownCompanyGames(name: string): Promise<GameCard[]> {
  return db
    .select(gameCard)
    .from(games)
    .where(or(arrayContains(games.developers, [name]), arrayContains(games.publishers, [name])))
    .orderBy(sql`${games.releaseDate} desc nulls last`)
    .limit(60);
}

async function companiesCached(query: string): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return provider.companies(query);
}

export async function searchCompanies(query: string, limit = 8): Promise<string[]> {
  const company = sql<string>`unnest(${games.developers} || ${games.publishers})`.as("company");
  const all = db.selectDistinct({ company }).from(games).as("companies");
  const [known, external] = await Promise.all([
    db.select({ name: all.company }).from(all).where(sql`${all.company} ilike ${`%${escapeLike(query)}%`}`).limit(30),
    companiesCached(query).catch((e) => {
      console.error("[empresas]", e instanceof Error ? e.message : e);
      return [];
    }),
  ]);
  const wanted = normalize(query);
  const names = new Map<string, string>();
  for (const name of [...external, ...known.map((k) => k.name)]) {
    // As APIs também casam por apelido e país; aqui só interessa o nome.
    if (normalize(name).includes(wanted) && !names.has(normalize(name))) names.set(normalize(name), name);
  }
  const rank = (n: string) => (n === wanted ? 0 : n.startsWith(wanted) ? 1 : 2);
  return [...names]
    .sort(([a], [b]) => rank(a) - rank(b) || a.length - b.length)
    .slice(0, limit)
    .map(([, name]) => name);
}

/* ---------- página do jogo ---------- */

/** O Wikidata não tem resumo: ele vem da Wikipédia na primeira visita e fica gravado. */
export async function getWikiSummary(gameId: number, externalId: number): Promise<string | null> {
  "use cache";
  cacheLife("days");
  try {
    const summary = await wikidataSummary(externalId);
    if (summary) await db.update(games).set({ summary }).where(eq(games.id, gameId));
    return summary;
  } catch (e) {
    cacheLife("minutes");
    console.error("[resumo]", e instanceof Error ? e.message : e);
    return null;
  }
}

const RECHECK_PLATFORMS = 30 * 24 * 60 * 60 * 1000;

/** A Steam só conhece PC: soma os consoles que o Wikidata lista. Cada jogo é conferido uma vez por mês. */
export async function completePlatforms(gameIds: number[]): Promise<void> {
  for (let i = 0; i < gameIds.length; i += 100) {
    const rows = await db
      .select({ id: games.id, appid: games.steamAppId, name: games.name, releaseDate: games.releaseDate })
      .from(games)
      .where(
        and(
          inArray(games.id, gameIds.slice(i, i + 100)),
          eq(games.source, "steam"),
          isNotNull(games.steamAppId),
          or(isNull(games.platformsAt), lt(games.platformsAt, new Date(Date.now() - RECHECK_PLATFORMS))),
        ),
      )
      .orderBy(games.id);
    if (!rows.length) continue;
    const found = await wikidataPlatforms(rows.map((g) => ({ ...g, appid: g.appid! })));
    const extra = JSON.stringify(rows.map((g) => ({ id: g.id, extra: found.get(g.id) ?? [] })));
    await db.execute(sql`
      update ${games} set platforms_at = now(), platforms = array(
        select p from unnest(${games.platforms} || x.extra) with ordinality as t(p, n) group by p order by min(n)
      )
      from jsonb_to_recordset(${extra}::jsonb) as x(id int, extra text[])
      where ${games.id} = x.id`);
  }
}

/** Plataformas em que o jogo saiu. Se a conferência falhar, valem as que já se conhecem. */
export async function getPlatforms(gameId: number): Promise<string[] | null> {
  await completePlatforms([gameId]).catch((e) => console.error("[plataformas]", e instanceof Error ? e.message : e));
  const [game] = await db.select({ platforms: games.platforms }).from(games).where(eq(games.id, gameId));
  return game?.platforms ?? null;
}

export async function getGame(slug: string): Promise<Game | null> {
  "use cache";
  cacheLife("hours");
  const bySlug = () => db.select().from(games).where(eq(games.slug, slug));
  let [game] = await bySlug();
  if (!game) {
    cacheLife("seconds");
    return null;
  }
  if (game.source === "steam" && !game.platformsAt) {
    try {
      await completePlatforms([game.id]);
      [game] = await bySlug();
    } catch (e) {
      cacheLife("minutes");
      console.error("[plataformas]", e instanceof Error ? e.message : e);
    }
  }
  if (Date.now() - game.fetchedAt.getTime() < STALE_AFTER) return game;
  try {
    const fresh = await fetchGame(game.source, game.externalId);
    if (fresh) {
      await saveGames([fresh]);
      if (fresh.fetchedAt?.getTime() === 0) cacheLife("minutes");
      const [updated] = await db.select().from(games).where(eq(games.id, game.id));
      return updated ?? game;
    }
  } catch (e) {
    // API fora do ar: a cópia do banco continua servindo.
    console.error("[jogo]", e instanceof Error ? e.message : e);
  }
  return game;
}
