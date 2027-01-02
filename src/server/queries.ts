import "server-only";
import { and, asc, avg, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, ne, or, type SQL, sql, sum } from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import {
  activities,
  comments,
  entries,
  favorites,
  friendships,
  games,
  likes,
  listItems,
  lists,
  logs,
  notifications,
  steamGames,
  unlocks,
  user,
} from "@/db/schema";
import { type GameCard, normalize, type StatusKey, type UserCard } from "@/lib/shared";
import { getSteamAccount, isPlatinum } from "./achievements";
import { gameCard } from "./games";
import { steamEnabled } from "./steam";

/** Com leftJoin em steamGames por platinumOf: diz se a pessoa platinou o jogo. */
const platinum = isNotNull(steamGames.gameId).mapWith(Boolean);
const platinumOf = (userId: AnyPgColumn, gameId: AnyPgColumn) => and(eq(steamGames.userId, userId), eq(steamGames.gameId, gameId), isPlatinum);

/** O mesmo jogo na Steam, platinado ou não, para saber quando foi jogado. */
const onSteam = alias(steamGames, "on_steam");

const userCard = { id: user.id, name: user.name, username: user.username, image: user.image };
/** Um jogo está na coleção se tem status, nota ou horas (o que vem da Steam); só curtir não basta. */
const inLibrary = or(isNotNull(entries.status), isNotNull(entries.rating), gt(entries.hours, 0))!;
/** Já jogado: tem nota ou horas, ou um status que não seja "pensando em jogar". */
const played = or(isNotNull(entries.rating), ne(entries.status, "backlog"), gt(entries.hours, 0))!;
const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/* ---------- pessoas ---------- */

export async function getUser(username: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user:${username.toLowerCase()}`);
  const [found] = await db
    .select({
      ...userCard,
      bio: user.bio,
      location: user.location,
      website: user.website,
      createdAt: user.createdAt,
      bannerUrl: user.bannerUrl,
      bannerPosition: user.bannerPosition,
      hue: user.profileHue,
      chroma: user.profileChroma,
      order: user.profileOrder,
      bannerGame: { ...gameCard, backdropUrl: games.backdropUrl, screenshots: games.screenshots },
    })
    .from(user)
    .leftJoin(games, eq(games.id, user.bannerGameId))
    .where(eq(user.username, username.toLowerCase()));
  if (!found) {
    cacheLife("seconds");
    return null;
  }
  const { bannerUrl, bannerPosition, bannerGame, hue, chroma, ...profile } = found;
  const images = bannerGame ? bannerImages(bannerGame) : [];
  // As imagens de um jogo mudam de endereço de vez em quando; aí vale a arte principal.
  const url = images.find((i) => i === bannerUrl) ?? images[0];
  return { ...profile, color: hue === null ? null : { hue, chroma }, banner: bannerGame && url ? { gameId: bannerGame.id, gameName: bannerGame.name, url, position: bannerPosition } : null };
}

/** Imagens de um jogo que servem de banner, com a arte principal na frente. */
export const bannerImages = (game: { backdropUrl: string | null; screenshots: string[] }) => [
  ...new Set([...(game.backdropUrl ? [game.backdropUrl] : []), ...game.screenshots]),
];

/** Jogos da conta que têm imagem para virar banner. */
export async function getBannerGames(userId: string, query: string, limit = 24) {
  const rows = await db
    .select({ id: games.id, name: games.name, backdropUrl: games.backdropUrl, screenshots: games.screenshots })
    .from(entries)
    .innerJoin(games, eq(games.id, entries.gameId))
    .leftJoin(favorites, and(eq(favorites.userId, entries.userId), eq(favorites.gameId, entries.gameId)))
    .where(
      and(
        eq(entries.userId, userId),
        or(isNotNull(games.backdropUrl), sql`cardinality(${games.screenshots}) > 0`),
        query ? ilike(games.name, `%${escapeLike(query)}%`) : undefined,
      ),
    )
    .orderBy(sql`${favorites.position} asc nulls last`, desc(entries.updatedAt), asc(games.id))
    .limit(limit);
  return rows.map((g) => ({ id: g.id, name: g.name, images: bannerImages(g) }));
}
export type BannerGame = Awaited<ReturnType<typeof getBannerGames>>[number];

export async function getFriendIds(userId: string): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`friends:${userId}`);
  const rows = await db
    .select({ a: friendships.requesterId, b: friendships.addresseeId })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)),
      ),
    );
  return rows.map((r) => (r.a === userId ? r.b : r.a));
}

export async function getUsers(ids: string[]): Promise<UserCard[]> {
  if (!ids.length) return [];
  return db.select(userCard).from(user).where(inArray(user.id, ids)).orderBy(asc(user.name));
}

export type FriendState = "self" | "none" | "sent" | "received" | "friends";

export async function getFriendStates(viewerId: string, ids: string[]): Promise<Record<string, FriendState>> {
  const states: Record<string, FriendState> = Object.fromEntries(ids.map((id) => [id, "none" as const]));
  if (!ids.length) return states;
  const rows = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, viewerId), inArray(friendships.addresseeId, ids)),
        and(eq(friendships.addresseeId, viewerId), inArray(friendships.requesterId, ids)),
      ),
    );
  for (const r of rows) {
    const other = r.requesterId === viewerId ? r.addresseeId : r.requesterId;
    states[other] = r.status === "accepted" ? "friends" : r.requesterId === viewerId ? "sent" : "received";
  }
  if (ids.includes(viewerId)) states[viewerId] = "self";
  return states;
}

export async function getPendingRequests(userId: string) {
  const received = await db
    .select(userCard)
    .from(friendships)
    .innerJoin(user, eq(user.id, friendships.requesterId))
    .where(and(eq(friendships.addresseeId, userId), eq(friendships.status, "pending")))
    .orderBy(desc(friendships.createdAt));
  const sent = await db
    .select(userCard)
    .from(friendships)
    .innerJoin(user, eq(user.id, friendships.addresseeId))
    .where(and(eq(friendships.requesterId, userId), eq(friendships.status, "pending")))
    .orderBy(desc(friendships.createdAt));
  return { received, sent };
}

/** Membros com quantos jogos cada um registrou; sem busca, os mais ativos vêm primeiro. */
export async function findMembers(query: string, limit = 30) {
  const term = `%${escapeLike(query)}%`;
  return db
    .select({ ...userCard, bio: user.bio, games: count(entries.gameId) })
    .from(user)
    .leftJoin(entries, and(eq(entries.userId, user.id), inLibrary))
    .where(query ? or(ilike(user.username, term), ilike(user.name, term)) : undefined)
    .groupBy(user.id)
    .orderBy(desc(count(entries.gameId)), asc(user.username))
    .limit(limit);
}

/* ---------- reviews ---------- */

export type Review = {
  id: number;
  body: string | null;
  rating: number | null;
  liked: boolean;
  replay: boolean;
  spoilers: boolean;
  playedOn: string | null;
  createdAt: Date;
  user: UserCard;
  game: GameCard;
  /** Se quem escreveu platinou o jogo. */
  platinum: boolean;
  /** Status do jogo na conta de quem escreveu. */
  status: StatusKey | null;
  likes: number;
  comments: number;
  likedByMe: boolean;
};

async function socialCounts(kind: "logId" | "listId", ids: number[], viewerId?: string) {
  if (!ids.length) return () => ({ likes: 0, comments: 0, likedByMe: false });
  const [likeRows, commentRows, mine] = await Promise.all([
    db.select({ id: likes[kind], n: count() }).from(likes).where(inArray(likes[kind], ids)).groupBy(likes[kind]),
    db.select({ id: comments[kind], n: count() }).from(comments).where(inArray(comments[kind], ids)).groupBy(comments[kind]),
    viewerId
      ? db.select({ id: likes[kind] }).from(likes).where(and(eq(likes.userId, viewerId), inArray(likes[kind], ids)))
      : [],
  ]);
  const likeMap = new Map(likeRows.map((r) => [r.id, r.n]));
  const commentMap = new Map(commentRows.map((r) => [r.id, r.n]));
  const mineSet = new Set(mine.map((r) => r.id));
  return (id: number) => ({
    likes: likeMap.get(id) ?? 0,
    comments: commentMap.get(id) ?? 0,
    likedByMe: mineSet.has(id),
  });
}

type ReviewFilter = {
  id?: number;
  gameId?: number;
  userIds?: string[];
  /** Só registros com texto. */
  withBody?: boolean;
  popular?: boolean;
  viewerId?: string;
  limit?: number;
  offset?: number;
};

export async function getReviews(f: ReviewFilter): Promise<Review[]> {
  if (f.userIds && !f.userIds.length) return [];
  const where = [
    f.id !== undefined ? eq(logs.id, f.id) : undefined,
    f.gameId !== undefined ? eq(logs.gameId, f.gameId) : undefined,
    f.userIds ? inArray(logs.userId, f.userIds) : undefined,
    f.withBody ? isNotNull(logs.body) : undefined,
  ];
  const likeCount = db
    .select({ logId: likes.logId, n: count().as("n") })
    .from(likes)
    .where(isNotNull(likes.logId))
    .groupBy(likes.logId)
    .as("like_count");
  const order = f.popular ? [sql`coalesce(${likeCount.n}, 0) desc`, desc(logs.id)] : [desc(logs.id)];
  const rows = await db
    .select({ log: logs, user: userCard, game: gameCard, platinum, status: entries.status })
    .from(logs)
    .innerJoin(user, eq(user.id, logs.userId))
    .innerJoin(games, eq(games.id, logs.gameId))
    .leftJoin(steamGames, platinumOf(logs.userId, logs.gameId))
    .leftJoin(entries, and(eq(entries.userId, logs.userId), eq(entries.gameId, logs.gameId)))
    .leftJoin(likeCount, eq(likeCount.logId, logs.id))
    .where(and(...where))
    .orderBy(...order)
    .limit(f.limit ?? 20)
    .offset(f.offset ?? 0);
  const social = await socialCounts("logId", rows.map((r) => r.log.id), f.viewerId);
  return rows.map(({ log, user, game, platinum, status }) => ({
    id: log.id,
    body: log.body,
    rating: log.rating,
    liked: log.liked,
    replay: log.replay,
    spoilers: log.spoilers,
    playedOn: log.playedOn,
    createdAt: log.createdAt,
    user,
    game,
    platinum,
    status,
    ...social(log.id),
  }));
}

export async function getComments(target: { logId: number } | { listId: number }) {
  return db
    .select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, user: userCard })
    .from(comments)
    .innerJoin(user, eq(user.id, comments.userId))
    .where("logId" in target ? eq(comments.logId, target.logId) : eq(comments.listId, target.listId))
    .orderBy(asc(comments.id));
}

/* ---------- atividade ---------- */

const otherUser = alias(user, "other_user");

export async function getFeed(where: { userIds: string[]; viewerId?: string }, limit = 30, before?: number) {
  if (!where.userIds.length) return [];
  const rows = await db
    .select({
      id: activities.id,
      type: activities.type,
      status: activities.status,
      /** Status atual do jogo na conta da pessoa. */
      entryStatus: entries.status,
      createdAt: activities.createdAt,
      user: userCard,
      game: gameCard,
      log: { id: logs.id, body: logs.body, rating: logs.rating, liked: logs.liked, replay: logs.replay, spoilers: logs.spoilers },
      list: { id: lists.id, title: lists.title },
      other: { id: otherUser.id, name: otherUser.name, username: otherUser.username, image: otherUser.image },
    })
    .from(activities)
    .innerJoin(user, eq(user.id, activities.userId))
    .leftJoin(games, eq(games.id, activities.gameId))
    .leftJoin(entries, and(eq(entries.userId, activities.userId), eq(entries.gameId, activities.gameId)))
    .leftJoin(logs, eq(logs.id, activities.logId))
    .leftJoin(lists, eq(lists.id, activities.listId))
    .leftJoin(otherUser, eq(otherUser.id, activities.otherUserId))
    .where(
      and(
        inArray(activities.userId, where.userIds),
        or(isNull(activities.listId), eq(lists.isPublic, true)),
        before ? lt(activities.id, before) : undefined,
      ),
    )
    .orderBy(desc(activities.id))
    .limit(limit);
  const social = await socialCounts("logId", rows.flatMap((r) => r.log?.id ?? []), where.viewerId);
  return rows.map((r) => ({ ...r, log: r.log && { ...r.log, ...social(r.log.id) } }));
}
export type FeedItem = Awaited<ReturnType<typeof getFeed>>[number];

/** O que cada amigo jogou por último: um pôster por jogo+pessoa. */
export async function getFriendsLatest(friendIds: string[], limit = 6) {
  if (!friendIds.length) return [];
  return db
    .select({
      user: userCard,
      game: gameCard,
      status: entries.status,
      rating: entries.rating,
      liked: entries.liked,
      platinum,
      updatedAt: entries.updatedAt,
    })
    .from(entries)
    .innerJoin(user, eq(user.id, entries.userId))
    .innerJoin(games, eq(games.id, entries.gameId))
    .leftJoin(steamGames, platinumOf(entries.userId, entries.gameId))
    .where(and(inArray(entries.userId, friendIds), played))
    .orderBy(desc(entries.updatedAt))
    .limit(limit);
}

/** Amigos que têm este jogo na conta. */
export async function getFriendsOnGame(friendIds: string[], gameId: number) {
  if (!friendIds.length) return [];
  return db
    .select({ user: userCard, status: entries.status, rating: entries.rating, hours: entries.hours })
    .from(entries)
    .innerJoin(user, eq(user.id, entries.userId))
    .where(and(eq(entries.gameId, gameId), inArray(entries.userId, friendIds), inLibrary))
    .orderBy(desc(entries.updatedAt))
    .limit(24);
}

/* ---------- estatísticas ---------- */

const emptyStatusCounts = (): Record<StatusKey, number> => ({ playing: 0, completed: 0, backlog: 0, paused: 0, dropped: 0 });

async function ratingSummary(where: SQL) {
  const rows = await db
    .select({ rating: entries.rating, n: count() })
    .from(entries)
    .where(and(where, isNotNull(entries.rating)))
    .groupBy(entries.rating);
  const histogram = Array.from({ length: 10 }, (_, i) => rows.find((r) => r.rating === i + 1)?.n ?? 0);
  const total = histogram.reduce((a, b) => a + b, 0);
  const average = total ? histogram.reduce((acc, n, i) => acc + n * (i + 1), 0) / total : null;
  return { histogram, total, average };
}

async function statusCounts(where: SQL) {
  const rows = await db
    .select({ status: entries.status, n: count() })
    .from(entries)
    .where(and(where, isNotNull(entries.status)))
    .groupBy(entries.status);
  const counts = emptyStatusCounts();
  for (const r of rows) counts[r.status!] = r.n;
  return counts;
}

export async function getGameStats(gameId: number) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`game-stats:${gameId}`);
  const where = eq(entries.gameId, gameId);
  const [ratings, byStatus, [liked], [inLists]] = await Promise.all([
    ratingSummary(where),
    statusCounts(where),
    db.select({ n: count() }).from(entries).where(and(where, eq(entries.liked, true))),
    db
      .select({ n: count() })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(and(eq(listItems.gameId, gameId), eq(lists.isPublic, true))),
  ]);
  return { ratings, byStatus, likes: liked.n, lists: inLists.n };
}

export async function getUserStats(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`);
  const where = eq(entries.userId, userId);
  const [ratings, byStatus, [totals], [reviewCount]] = await Promise.all([
    ratingSummary(where),
    statusCounts(where),
    db
      .select({ hours: sum(entries.hours).mapWith(Number), games: sql<number>`(count(*) filter (where ${inLibrary}))::int` })
      .from(entries)
      .where(where),
    db.select({ n: count() }).from(logs).where(and(eq(logs.userId, userId), isNotNull(logs.body))),
  ]);
  return {
    ratings,
    byStatus,
    hours: totals.hours ?? 0,
    reviews: reviewCount.n,
    total: totals.games,
  };
}

/** Gêneros ou estúdios mais frequentes entre os jogos que a pessoa já jogou. */
function topLabels(userId: string, column: AnyPgColumn, limit: number) {
  return db
    .select({ label: sql<string>`unnest(${column})`, n: count(), rating: avg(entries.rating).mapWith(Number) })
    .from(entries)
    .innerJoin(games, eq(games.id, entries.gameId))
    .where(and(eq(entries.userId, userId), played))
    .groupBy(sql`1`)
    .orderBy(desc(count()), sql`1`)
    .limit(limit);
}

/** O que a pessoa joga e onde, para o resumo do perfil. */
export async function getUserTaste(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`);
  // Sem plataforma escolhida, só dá para ter certeza quando o jogo saiu em uma só.
  const platform = sql<string>`coalesce(${entries.platform}, case when cardinality(${games.platforms}) = 1 then ${games.platforms}[1] end)`;
  const [genres, platforms] = await Promise.all([
    topLabels(userId, games.genres, 6),
    db
      .select({ name: platform })
      .from(entries)
      .innerJoin(games, eq(games.id, entries.gameId))
      .where(and(eq(entries.userId, userId), played, isNotNull(platform)))
      .groupBy(sql`1`)
      .orderBy(desc(count()), sql`1`),
  ]);
  return { genres, platforms: platforms.map((p) => p.name) };
}

/** Semanas do calendário de atividade: cabem 53 em um ano. */
const CALENDAR_WEEKS = 53;

/**
 * Atividade por dia no último ano: conquistas desbloqueadas, reviews e trocas de status.
 * As semanas começam no domingo e a última termina hoje.
 */
export async function getActivityCalendar(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`);
  const zone = "America/Sao_Paulo";
  const today = new Date(`${new Date().toLocaleDateString("sv-SE", { timeZone: zone })}T00:00:00Z`);
  const length = (CALENDAR_WEEKS - 1) * 7 + today.getUTCDay() + 1;
  const dates = Array.from({ length }, (_, i) => new Date(today.getTime() - (length - 1 - i) * 86_400_000).toISOString().slice(0, 10));
  const { rows } = await db.execute<{ day: string; n: number }>(sql`
    select day::text as day, count(*)::int as n from (
      select (${unlocks.unlockedAt} at time zone ${zone})::date as day from ${unlocks} where ${unlocks.userId} = ${userId}
      union all
      select coalesce(${logs.playedOn}, (${logs.createdAt} at time zone ${zone})::date) from ${logs} where ${logs.userId} = ${userId}
      union all
      select (${activities.createdAt} at time zone ${zone})::date from ${activities} where ${activities.userId} = ${userId} and ${activities.type} = 'status'
    ) as events
    where day >= ${dates[0]}::date
    group by day`);
  const counts = new Map(rows.map((r) => [r.day, r.n]));
  return dates.map((date) => ({ date, n: counts.get(date) ?? 0 }));
}
export type ActivityDay = Awaited<ReturnType<typeof getActivityCalendar>>[number];

/** Recortes mais pesados, usados só na página de estatísticas. */
export async function getUserBreakdown(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`);
  const mine = and(eq(entries.userId, userId), played);
  const releaseYear = sql<number>`extract(year from ${games.releaseDate})::int`;
  const [genres, developers, years, longest] = await Promise.all([
    topLabels(userId, games.genres, 10),
    topLabels(userId, games.developers, 10),
    db
      .select({ year: releaseYear, n: count() })
      .from(entries)
      .innerJoin(games, eq(games.id, entries.gameId))
      .where(and(mine, isNotNull(games.releaseDate)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({ game: gameCard, status: entries.status, hours: entries.hours, platinum })
      .from(entries)
      .innerJoin(games, eq(games.id, entries.gameId))
      .leftJoin(steamGames, platinumOf(entries.userId, entries.gameId))
      .where(and(eq(entries.userId, userId), isNotNull(entries.hours)))
      .orderBy(desc(entries.hours))
      .limit(6),
  ]);
  return { genres, developers, years, longest };
}

/* ---------- biblioteca ---------- */

export async function getEntry(userId: string, gameId: number) {
  const [entry] = await db.select().from(entries).where(and(eq(entries.userId, userId), eq(entries.gameId, gameId)));
  return entry ?? null;
}

export const LIBRARY_SORTS = [
  { key: "recentes", label: "Atualizados por último" },
  /** Só aparece para quem tem datas da Steam ou de conquistas (hasLastPlayed). */
  { key: "jogados", label: "Jogados por último" },
  { key: "nota", label: "Maior nota" },
  { key: "nome", label: "Nome" },
  { key: "lancamento", label: "Lançamento" },
  { key: "horas", label: "Mais jogados" },
] as const;

export async function getLibrary(
  userId: string,
  opts: { status?: StatusKey; liked?: boolean; sort?: string; query?: string; limit?: number; offset?: number },
) {
  const name = normalize(opts.query ?? "").replaceAll(" ", "");
  const order = {
    // Sem a data da Steam, a última conquista é a melhor aproximação.
    jogados: sql`coalesce(${onSteam.lastPlayedAt}, (select max(${unlocks.unlockedAt}) from ${unlocks} where ${unlocks.userId} = ${onSteam.userId} and ${unlocks.gameId} = ${onSteam.gameId})) desc nulls last`,
    nota: sql`${entries.rating} desc nulls last`,
    nome: asc(games.name),
    lancamento: sql`${games.releaseDate} desc nulls last`,
    horas: sql`${entries.hours} desc nulls last`,
  }[opts.sort ?? ""];
  return db
    .select({ game: gameCard, status: entries.status, rating: entries.rating, liked: entries.liked, hours: entries.hours, platform: entries.platform, platinum })
    .from(entries)
    .innerJoin(games, eq(games.id, entries.gameId))
    .leftJoin(steamGames, platinumOf(entries.userId, entries.gameId))
    // O que é escondido ou privado na Steam não revela quando foi jogado.
    .leftJoin(onSteam, and(eq(onSteam.userId, entries.userId), eq(onSteam.gameId, entries.gameId), inArray(onSteam.visibility, ["auto", "shown"])))
    .where(
      and(
        eq(entries.userId, userId),
        opts.liked ? eq(entries.liked, true) : inLibrary,
        opts.status ? eq(entries.status, opts.status) : undefined,
        // Sem acento, espaço nem pontuação: "pokemon" acha "Pokémon" e "spiderman" acha "Spider-Man".
        name
          ? sql`strpos(regexp_replace(translate(lower(${games.name}), 'áàâãäåéèêëíìîïóòôõöúùûüçñ™®©', 'aaaaaaeeeeiiiiooooouuuucn'), '[^[:alnum:]]+', '', 'g'), ${name}) > 0`
          : undefined,
      ),
    )
    .orderBy(...(order ? [order] : []), desc(entries.updatedAt), asc(games.id))
    .limit(opts.limit ?? 72)
    .offset(opts.offset ?? 0);
}

export async function getFavorites(userId: string) {
  const rows = await db
    .select({ game: gameCard, backdropUrl: games.backdropUrl, platinum, status: entries.status })
    .from(favorites)
    .innerJoin(games, eq(games.id, favorites.gameId))
    .leftJoin(steamGames, platinumOf(favorites.userId, favorites.gameId))
    .leftJoin(entries, and(eq(entries.userId, favorites.userId), eq(entries.gameId, favorites.gameId)))
    .where(eq(favorites.userId, userId))
    .orderBy(asc(favorites.position));
  return rows;
}

/** Estado compacto da conta de quem está logado, consumido pelos menus de contexto. */
export async function getMyLibrary(userId: string) {
  const [entryRows, favoriteRows, platinumRows, listRows, unread, friends, steam] = await Promise.all([
    db
      .select({ gameId: entries.gameId, status: entries.status, rating: entries.rating, liked: entries.liked, platform: entries.platform, hours: entries.hours })
      .from(entries)
      .where(eq(entries.userId, userId)),
    db.select({ gameId: favorites.gameId }).from(favorites).where(eq(favorites.userId, userId)).orderBy(asc(favorites.position)),
    db.select({ gameId: steamGames.gameId }).from(steamGames).where(and(eq(steamGames.userId, userId), isPlatinum)),
    db.select({ id: lists.id, title: lists.title }).from(lists).where(eq(lists.userId, userId)).orderBy(desc(lists.updatedAt)),
    getUnreadCount(userId),
    getFriendIds(userId),
    steamEnabled ? getSteamAccount(userId) : null,
  ]);
  return {
    entries: Object.fromEntries(entryRows.map(({ gameId, ...e }) => [gameId, e])),
    favorites: favoriteRows.map((f) => f.gameId),
    platinums: platinumRows.flatMap((p) => p.gameId ?? []),
    lists: listRows,
    unread,
    friends,
    /** Hora de ler a Steam de novo. */
    steamStale: !!steam && (!steam.syncedAt || Date.now() - steam.syncedAt.getTime() > 6 * 60 * 60 * 1000),
  };
}
export type MyLibrary = Awaited<ReturnType<typeof getMyLibrary>>;

/** Jogos em alta na comunidade nos últimos 7 dias. */
export async function getTrending(limit = 6): Promise<GameCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("community");
  const week = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return db
    .select(gameCard)
    .from(entries)
    .innerJoin(games, eq(games.id, entries.gameId))
    .where(gte(entries.updatedAt, week))
    .groupBy(games.id)
    .orderBy(desc(count()), desc(games.id))
    .limit(limit);
}

/** O cache é separado por pessoa (`viewerId`): cada uma vê as próprias curtidas. */
export async function getPopularReviews(limit = 5, viewerId?: string): Promise<Review[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("community");
  return getReviews({ withBody: true, popular: true, viewerId, limit });
}

/* ---------- listas ---------- */

export type ListSummary = {
  id: number;
  title: string;
  description: string | null;
  ranked: boolean;
  isPublic: boolean;
  updatedAt: Date;
  user: UserCard;
  games: number;
  covers: GameCard[];
  likes: number;
  comments: number;
  likedByMe: boolean;
};

export async function getLists(f: {
  id?: number;
  userId?: string;
  gameId?: number;
  likedBy?: string;
  viewerId?: string;
  popular?: boolean;
  limit?: number;
  offset?: number;
}): Promise<ListSummary[]> {
  const itemCount = db
    .select({ listId: listItems.listId, n: count().as("item_n") })
    .from(listItems)
    .groupBy(listItems.listId)
    .as("item_count");
  const likeCount = db
    .select({ listId: likes.listId, n: count().as("like_n") })
    .from(likes)
    .where(isNotNull(likes.listId))
    .groupBy(likes.listId)
    .as("like_count");
  const rows = await db
    .select({ list: lists, user: userCard, games: sql<number>`coalesce(${itemCount.n}, 0)::int` })
    .from(lists)
    .innerJoin(user, eq(user.id, lists.userId))
    .leftJoin(itemCount, eq(itemCount.listId, lists.id))
    .leftJoin(likeCount, eq(likeCount.listId, lists.id))
    .where(
      and(
        f.id !== undefined ? eq(lists.id, f.id) : undefined,
        f.userId ? eq(lists.userId, f.userId) : undefined,
        f.gameId !== undefined
          ? inArray(lists.id, db.select({ id: listItems.listId }).from(listItems).where(eq(listItems.gameId, f.gameId)))
          : undefined,
        f.likedBy
          ? inArray(lists.id, db.select({ id: likes.listId }).from(likes).where(and(eq(likes.userId, f.likedBy), isNotNull(likes.listId))))
          : undefined,
        // Lista privada só aparece para quem criou.
        or(eq(lists.isPublic, true), f.viewerId ? eq(lists.userId, f.viewerId) : undefined),
      ),
    )
    .orderBy(...(f.popular ? [sql`coalesce(${likeCount.n}, 0) desc`] : []), desc(lists.updatedAt))
    .limit(f.limit ?? 24)
    .offset(f.offset ?? 0);

  const ids = rows.map((r) => r.list.id);
  const [covers, social] = await Promise.all([
    ids.length
      ? db
          .select({ listId: listItems.listId, game: gameCard })
          .from(listItems)
          .innerJoin(games, eq(games.id, listItems.gameId))
          .where(and(inArray(listItems.listId, ids), lt(listItems.position, 5)))
          .orderBy(asc(listItems.position))
      : [],
    socialCounts("listId", ids, f.viewerId),
  ]);
  return rows.map(({ list, user, games }) => ({
    id: list.id,
    title: list.title,
    description: list.description,
    ranked: list.ranked,
    isPublic: list.isPublic,
    updatedAt: list.updatedAt,
    user,
    games,
    covers: covers.filter((c) => c.listId === list.id).map((c) => c.game),
    ...social(list.id),
  }));
}

export async function getListItems(listId: number) {
  return db
    .select({ game: gameCard, note: listItems.note, backdropUrl: games.backdropUrl, status: entries.status })
    .from(listItems)
    .innerJoin(games, eq(games.id, listItems.gameId))
    .innerJoin(lists, eq(lists.id, listItems.listId))
    // O status é o de quem fez a lista.
    .leftJoin(entries, and(eq(entries.userId, lists.userId), eq(entries.gameId, listItems.gameId)))
    .where(eq(listItems.listId, listId))
    .orderBy(asc(listItems.position));
}

/* ---------- notificações ---------- */

export async function getUnreadCount(userId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row.n;
}

export async function getNotifications(userId: string) {
  return db
    .select({
      id: notifications.id,
      type: notifications.type,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actor: userCard,
      log: { id: logs.id, game: games.name },
      list: { id: lists.id, title: lists.title },
      comment: comments.body,
    })
    .from(notifications)
    .innerJoin(user, eq(user.id, notifications.actorId))
    .leftJoin(logs, eq(logs.id, notifications.logId))
    .leftJoin(games, eq(games.id, logs.gameId))
    .leftJoin(lists, eq(lists.id, notifications.listId))
    .leftJoin(comments, eq(comments.id, notifications.commentId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.id))
    .limit(60);
}
