import "server-only";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, or, sql, sum } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { achievements, entries, games, steamAccounts, steamGames, unlocks, user } from "@/db/schema";
import { RARITIES, type RarityKey, rarityOf } from "@/lib/shared";
import { gameCard } from "./games";

/** O que foi tirado da conta, ou é privado na Steam, não aparece em lugar nenhum. */
const visible = inArray(steamGames.visibility, ["auto", "shown"]);

/** Conta Steam ligada ao perfil, ou null. */
export async function getSteamAccount(userId: string) {
  const [account] = await db
    .select({ personaName: steamAccounts.personaName, profileUrl: steamAccounts.profileUrl, syncedAt: steamAccounts.syncedAt })
    .from(steamAccounts)
    .where(eq(steamAccounts.userId, userId));
  return account ?? null;
}

const emptyRarities = () => Object.fromEntries(RARITIES.map((r) => [r.key, 0])) as Record<RarityKey, number>;

/** Quantas conquistas há em cada faixa de raridade. */
export function countRarities(percents: number[]) {
  const counts = emptyRarities();
  for (const p of percents) counts[rarityOf(p).key]++;
  return counts;
}

/** Resumo das conquistas de alguém, ou null se a Steam não estiver ligada. */
export async function getSteamSummary(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`);
  const account = await getSteamAccount(userId);
  if (!account) return null;
  const [[totals], percents] = await Promise.all([
    db
      .select({
        games: count(),
        pending: sql<number>`(count(*) filter (where ${steamGames.checkedAt} is null))::int`,
        minutes: sum(steamGames.minutes).mapWith(Number),
        unlocked: sum(steamGames.unlocked).mapWith(Number),
        perfect: sql<number>`(count(*) filter (where ${steamGames.total} > 0 and ${steamGames.unlocked} = ${steamGames.total}))::int`,
        // Só os jogos em que a pessoa começou a desbloquear, como a própria Steam calcula.
        completion: sql<number | null>`(avg(${steamGames.unlocked}::float / nullif(${steamGames.total}, 0)) filter (where ${steamGames.unlocked} > 0))::float`,
      })
      .from(steamGames)
      .where(and(eq(steamGames.userId, userId), visible)),
    db
      .select({ percent: achievements.percent })
      .from(unlocks)
      .innerJoin(achievements, and(eq(achievements.gameId, unlocks.gameId), eq(achievements.key, unlocks.key)))
      .where(eq(unlocks.userId, userId)),
  ]);
  return {
    ...account,
    games: totals.games,
    /** Jogos com as conquistas ainda não lidas. */
    pending: totals.pending,
    minutes: totals.minutes ?? 0,
    unlocked: totals.unlocked ?? 0,
    perfect: totals.perfect,
    completion: totals.completion,
    rarities: countRarities(percents.map((p) => p.percent)),
  };
}

/** Conquistas desbloqueadas: as últimas ou as mais raras. */
export async function getUnlocks(userId: string, order: "recentes" | "raras", limit: number) {
  return db
    .select({
      key: achievements.key,
      name: achievements.name,
      description: achievements.description,
      icon: achievements.icon,
      hidden: achievements.hidden,
      percent: achievements.percent,
      unlockedAt: unlocks.unlockedAt,
      game: gameCard,
    })
    .from(unlocks)
    .innerJoin(achievements, and(eq(achievements.gameId, unlocks.gameId), eq(achievements.key, unlocks.key)))
    .innerJoin(games, eq(games.id, unlocks.gameId))
    // Zero por cento é jogo sem estatística, não conquista impossível.
    .where(and(eq(unlocks.userId, userId), order === "recentes" ? isNotNull(unlocks.unlockedAt) : gt(achievements.percent, 0)))
    .orderBy(order === "recentes" ? desc(unlocks.unlockedAt) : asc(achievements.percent), asc(unlocks.gameId), asc(achievements.position))
    .limit(limit);
}
export type Unlock = Awaited<ReturnType<typeof getUnlocks>>[number];

export const STEAM_SORTS = [
  { key: "recentes", label: "Jogados por último" },
  { key: "progresso", label: "Mais completos" },
  { key: "horas", label: "Mais horas" },
] as const;

const isPerfect = and(gt(steamGames.total, 0), eq(steamGames.unlocked, steamGames.total));
/** Platinado e visível no perfil. */
export const isPlatinum = and(visible, isPerfect)!;

/** Com `perfect`, só as platinas: jogos com todas as conquistas. */
export async function getSteamGames(userId: string, opts: { sort: (typeof STEAM_SORTS)[number]["key"]; perfect?: boolean; limit: number; offset?: number }) {
  const order = {
    recentes: sql`${steamGames.lastPlayedAt} desc nulls last`,
    progresso: sql`${steamGames.unlocked}::float / nullif(${steamGames.total}, 0) desc nulls last`,
    horas: desc(steamGames.minutes),
  }[opts.sort];
  return db
    .select({
      game: gameCard,
      status: entries.status,
      minutes: steamGames.minutes,
      lastPlayedAt: steamGames.lastPlayedAt,
      unlocked: steamGames.unlocked,
      total: steamGames.total,
      checked: isNotNull(steamGames.checkedAt).mapWith(Boolean),
    })
    .from(steamGames)
    .innerJoin(games, eq(games.id, steamGames.gameId))
    .leftJoin(entries, and(eq(entries.userId, steamGames.userId), eq(entries.gameId, steamGames.gameId)))
    .where(and(eq(steamGames.userId, userId), visible, opts.perfect ? isPerfect : undefined))
    .orderBy(order, desc(steamGames.unlocked), asc(games.id))
    .limit(opts.limit)
    .offset(opts.offset ?? 0);
}

/** Se dá para saber quando a pessoa jogou: pela data da Steam, que falta em muitas contas, ou pelas conquistas. */
export async function hasLastPlayed(userId: string) {
  const rows = await db
    .select({ gameId: steamGames.gameId })
    .from(steamGames)
    .leftJoin(unlocks, and(eq(unlocks.userId, steamGames.userId), eq(unlocks.gameId, steamGames.gameId), isNotNull(unlocks.unlockedAt)))
    .where(and(eq(steamGames.userId, userId), visible, or(isNotNull(steamGames.lastPlayedAt), isNotNull(unlocks.unlockedAt))))
    .limit(1);
  return rows.length > 0;
}

/** Progresso de uma pessoa em um jogo, ou null se ele não veio da Steam dela. */
export async function getProgress(userId: string, gameId: number) {
  const [progress] = await db
    .select({ unlocked: steamGames.unlocked, total: steamGames.total })
    .from(steamGames)
    .where(and(eq(steamGames.userId, userId), eq(steamGames.gameId, gameId), visible, isNotNull(steamGames.checkedAt)));
  if (!progress) return null;
  const rows = await db
    .select({ key: unlocks.key, unlockedAt: unlocks.unlockedAt })
    .from(unlocks)
    .where(and(eq(unlocks.userId, userId), eq(unlocks.gameId, gameId)));
  return { ...progress, unlocks: new Map(rows.map((r) => [r.key, r.unlockedAt])) };
}

/** Números do jogo entre os membros daqui. */
export async function getMemberNumbers(gameId: number) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`game-stats:${gameId}`);
  const [[mine], [steam]] = await Promise.all([
    db
      .select({
        hours: sql<number | null>`(avg(${entries.hours}) filter (where ${entries.hours} > 0))::float`,
        finished: sql<number>`(count(*) filter (where ${entries.status} = 'completed'))::int`,
      })
      .from(entries)
      .where(eq(entries.gameId, gameId)),
    db
      .select({ perfect: sql<number>`(count(*) filter (where ${steamGames.total} > 0 and ${steamGames.unlocked} = ${steamGames.total}))::int` })
      .from(steamGames)
      .where(eq(steamGames.gameId, gameId)),
  ]);
  return { ...mine, perfect: steam.perfect };
}

/** Quem foi mais longe no jogo: conquistas primeiro, horas para desempatar. */
export async function getRanking(gameId: number, limit = 50) {
  return db
    .select({
      user: { id: user.id, name: user.name, username: user.username, image: user.image },
      status: entries.status,
      rating: entries.rating,
      hours: entries.hours,
      unlocked: steamGames.unlocked,
      total: steamGames.total,
    })
    .from(entries)
    .innerJoin(user, eq(user.id, entries.userId))
    .leftJoin(steamGames, and(eq(steamGames.userId, entries.userId), eq(steamGames.gameId, entries.gameId)))
    .where(and(eq(entries.gameId, gameId), or(gt(entries.hours, 0), gt(steamGames.unlocked, 0))))
    .orderBy(sql`coalesce(${steamGames.unlocked}, 0) desc`, sql`${entries.hours} desc nulls last`, asc(user.username))
    .limit(limit);
}

/** Tudo o que está na conta, para escolher o que remover; ou o que foi escondido, para trazer de volta. */
export async function getManagedGames(userId: string, hidden: boolean) {
  const card = { id: games.id, name: games.name, coverUrl: games.coverUrl };
  if (hidden) {
    return db
      .select({ ...card, hours: sql<number>`${steamGames.minutes} / 60.0`.mapWith(Number), private: sql<boolean>`${steamGames.visibility} = 'private'` })
      .from(steamGames)
      .innerJoin(games, eq(games.id, steamGames.gameId))
      .where(and(eq(steamGames.userId, userId), inArray(steamGames.visibility, ["hidden", "private"])))
      .orderBy(asc(games.name))
      .limit(2000);
  }
  return db
    .select({ ...card, hours: entries.hours, private: sql<boolean>`false` })
    .from(entries)
    .innerJoin(games, eq(games.id, entries.gameId))
    .where(and(eq(entries.userId, userId), or(isNotNull(entries.status), isNotNull(entries.rating), gt(entries.hours, 0))))
    .orderBy(asc(games.name))
    .limit(2000);
}
export type ManagedGame = Awaited<ReturnType<typeof getManagedGames>>[number];
