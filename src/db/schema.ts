import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- autenticação (better-auth) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  username: text("username").notNull().unique(),
  displayUsername: text("display_username"),
  bio: text("bio"),
  location: text("location"),
  website: text("website"),
  /** O banner é a arte de um jogo da pessoa: aqui só fica qual jogo, qual imagem e o enquadramento. */
  bannerGameId: integer("banner_game_id").references((): AnyPgColumn => games.id, { onDelete: "set null" }),
  /** Uma das imagens do jogo; nulo usa a arte principal. */
  bannerUrl: text("banner_url"),
  /** Altura do recorte, de 0 (topo) a 100 (base). */
  bannerPosition: smallint("banner_position").notNull().default(25),
  /** Matiz OKLCH (0 a 359) que tinge o perfil; nulo usa as cores do site. */
  profileHue: smallint("profile_hue"),
  /** Intensidade dessa cor, em % da padrão: 0 é cinza, 150 é a mais viva. */
  profileChroma: smallint("profile_chroma").notNull().default(100),
  /** Ordem das seções do perfil. O que faltar aqui vai para o fim. */
  profileOrder: text("profile_order").array().notNull().default(sql`'{}'`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Fotos de perfil: já chegam reduzidas do navegador (~20 KB), então cabem no banco. */
export const avatars = pgTable("avatars", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  base64: text("base64").notNull(),
});

/* ---------- jogos (cópia persistente do que vem da API) ---------- */

export const games = pgTable(
  "games",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    externalId: integer("external_id").notNull(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    summary: text("summary"),
    releaseDate: date("release_date"),
    coverUrl: text("cover_url"),
    backdropUrl: text("backdrop_url"),
    genres: text("genres").array().notNull().default(sql`'{}'`),
    platforms: text("platforms").array().notNull().default(sql`'{}'`),
    developers: text("developers").array().notNull().default(sql`'{}'`),
    publishers: text("publishers").array().notNull().default(sql`'{}'`),
    screenshots: text("screenshots").array().notNull().default(sql`'{}'`),
    externalScore: smallint("external_score"),
    /** Id na Steam, venha o jogo de lá ou de outra fonte. É o que liga o jogo às conquistas. */
    steamAppId: integer("steam_app_id"),
    achievementsAt: timestamp("achievements_at", { withTimezone: true }),
    /** Quando os consoles foram conferidos fora da Steam, que só conhece PC. */
    platformsAt: timestamp("platforms_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("games_source_external_idx").on(t.source, t.externalId), index("games_steam_app_idx").on(t.steamAppId)],
);

/** Conquistas de um jogo, com a porcentagem de jogadores da Steam que tem cada uma. */
export const achievements = pgTable(
  "achievements",
  {
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    position: smallint("position").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    icon: text("icon"),
    hidden: boolean("hidden").notNull().default(false),
    percent: real("percent").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.key] })],
);

/* ---------- biblioteca ---------- */

export const statusEnum = pgEnum("entry_status", ["playing", "completed", "backlog", "paused", "dropped"]);

/** Estado atual de um jogo na conta de alguém. Notas vão de 1 a 10 (meias estrelas). */
export const entries = pgTable(
  "entries",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    status: statusEnum("status"),
    rating: smallint("rating"),
    liked: boolean("liked").notNull().default(false),
    hours: real("hours"),
    platform: text("platform"),
    startedAt: date("started_at"),
    finishedAt: date("finished_at"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.gameId] }),
    index("entries_game_idx").on(t.gameId),
    index("entries_user_status_idx").on(t.userId, t.status),
    check("entries_rating_range", sql`${t.rating} between 1 and 10`),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] })],
);

/** Review de um jogo. Registros antigos, do tempo do diário, podem ter data e não ter texto. */
export const logs = pgTable(
  "logs",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    playedOn: date("played_on"),
    rating: smallint("rating"),
    liked: boolean("liked").notNull().default(false),
    replay: boolean("replay").notNull().default(false),
    body: text("body"),
    spoilers: boolean("spoilers").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("logs_user_idx").on(t.userId, t.playedOn),
    index("logs_game_idx").on(t.gameId),
    index("logs_created_idx").on(t.createdAt),
    check("logs_rating_range", sql`${t.rating} between 1 and 10`),
  ],
);

/* ---------- Steam ---------- */

export const steamAccounts = pgTable("steam_accounts", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  /** SteamID64: não cabe em um number, então fica como texto. */
  steamId: text("steam_id").notNull().unique(),
  personaName: text("persona_name").notNull(),
  profileUrl: text("profile_url").notNull(),
  /** Última vez que a lista de jogos foi lida. */
  syncedAt: timestamp("synced_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** O que a Steam diz de cada jogo de alguém. As horas também vão para `entries`. */
export const steamGames = pgTable(
  "steam_games",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    minutes: integer("minutes").notNull(),
    lastPlayedAt: timestamp("last_played_at", { withTimezone: true }),
    unlocked: smallint("unlocked").notNull().default(0),
    total: smallint("total").notNull().default(0),
    /**
     * auto: aparece. hidden: a pessoa tirou da conta. private: marcado como privado na Steam.
     * shown: a pessoa pediu para mostrar, mesmo que a Steam diga que é privado.
     */
    visibility: text("visibility", { enum: ["auto", "hidden", "private", "shown"] }).notNull().default("auto"),
    /** Nulo: as conquistas ainda precisam ser lidas. */
    checkedAt: timestamp("checked_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] }), index("steam_games_game_idx").on(t.gameId)],
);

export const unlocks = pgTable(
  "unlocks",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull(),
    key: text("key").notNull(),
    /** A Steam não sabe a data das conquistas mais antigas. */
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.gameId, t.key] }),
    index("unlocks_recent_idx").on(t.userId, t.unlockedAt),
    index("unlocks_achievement_idx").on(t.gameId, t.key),
    foreignKey({ columns: [t.gameId, t.key], foreignColumns: [achievements.gameId, achievements.key] }).onDelete("cascade"),
  ],
);

/* ---------- listas ---------- */

export const lists = pgTable(
  "lists",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    ranked: boolean("ranked").notNull().default(false),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("lists_user_idx").on(t.userId)],
);

export const listItems = pgTable(
  "list_items",
  {
    listId: integer("list_id").notNull().references(() => lists.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    note: text("note"),
  },
  (t) => [primaryKey({ columns: [t.listId, t.gameId] }), index("list_items_game_idx").on(t.gameId)],
);

/* ---------- social ---------- */

export const friendStatusEnum = pgEnum("friend_status", ["pending", "accepted"]);

export const friendships = pgTable(
  "friendships",
  {
    id: serial("id").primaryKey(),
    requesterId: text("requester_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    status: friendStatusEnum("status").notNull().default("pending"),
    createdAt: createdAt(),
  },
  (t) => [
    // Um único vínculo por par, não importa quem convidou.
    uniqueIndex("friendships_pair_idx").on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`,
    ),
    index("friendships_addressee_idx").on(t.addresseeId),
    index("friendships_requester_idx").on(t.requesterId),
    check("friendships_not_self", sql`${t.requesterId} <> ${t.addresseeId}`),
  ],
);

/** Curtida em uma review (log) ou em uma lista. */
export const likes = pgTable(
  "likes",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    logId: integer("log_id").references(() => logs.id, { onDelete: "cascade" }),
    listId: integer("list_id").references(() => lists.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("likes_user_log_idx").on(t.userId, t.logId),
    uniqueIndex("likes_user_list_idx").on(t.userId, t.listId),
    index("likes_log_idx").on(t.logId),
    index("likes_list_idx").on(t.listId),
    check("likes_one_target", sql`num_nonnulls(${t.logId}, ${t.listId}) = 1`),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    logId: integer("log_id").references(() => logs.id, { onDelete: "cascade" }),
    listId: integer("list_id").references(() => lists.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("comments_log_idx").on(t.logId),
    index("comments_list_idx").on(t.listId),
    check("comments_one_target", sql`num_nonnulls(${t.logId}, ${t.listId}) = 1`),
  ],
);

export const activityTypeEnum = pgEnum("activity_type", ["status", "log", "list", "friend"]);

export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    type: activityTypeEnum("type").notNull(),
    status: statusEnum("status"),
    gameId: integer("game_id").references(() => games.id, { onDelete: "cascade" }),
    logId: integer("log_id").references(() => logs.id, { onDelete: "cascade" }),
    listId: integer("list_id").references(() => lists.id, { onDelete: "cascade" }),
    otherUserId: text("other_user_id").references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("activities_user_idx").on(t.userId, t.createdAt),
    index("activities_game_idx").on(t.gameId, t.createdAt),
  ],
);

export const notificationTypeEnum = pgEnum("notification_type", [
  "friend_request",
  "friend_accept",
  "like",
  "comment",
]);

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    logId: integer("log_id").references(() => logs.id, { onDelete: "cascade" }),
    listId: integer("list_id").references(() => lists.id, { onDelete: "cascade" }),
    commentId: integer("comment_id").references(() => comments.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export type Game = typeof games.$inferSelect;
export type Status = (typeof statusEnum.enumValues)[number];
