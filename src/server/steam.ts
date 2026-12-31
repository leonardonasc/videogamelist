import "server-only";
import { and, asc, count, eq, gt, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { db } from "@/db";
import { achievements, entries, games, steamAccounts, steamGames, unlocks } from "@/db/schema";
import { getJson, TIMEOUT } from "./external";
import { completePlatforms, saveGames } from "./games";
import { provider, STALE_AFTER } from "./providers";

const API = "https://api.steampowered.com";
const KEY = process.env.STEAM_API_KEY;
/** Sem a chave as conquistas dos jogos continuam aparecendo; só não dá para ler a conta de ninguém. */
export const steamEnabled = !!KEY;

/** Falha que pode ser explicada para quem está usando. */
export class SteamError extends Error {}

const HOW_TO = "Na Steam, abra Editar perfil, Privacidade, e deixe “Detalhes dos jogos” como Público. Depois sincronize de novo.";
const PRIVATE_GAMES = `A Steam não mostrou seus jogos. ${HOW_TO}`;
const PRIVATE_ACHIEVEMENTS = `Seus jogos vieram, mas a Steam não deixou ler as conquistas. ${HOW_TO}`;
/** A Steam não deixa ver as conquistas: do perfil todo ou só deste jogo. */
class NotPublic extends Error {}

/* ---------- entrar pela Steam (OpenID 2.0) ---------- */

const OPENID = "https://steamcommunity.com/openid/login";
const OPENID_NS = "http://specs.openid.net/auth/2.0";
const SELECT = `${OPENID_NS}/identifier_select`;

export function steamLoginUrl(returnTo: string) {
  return `${OPENID}?${new URLSearchParams({
    "openid.ns": OPENID_NS,
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": new URL(returnTo).origin,
    "openid.identity": SELECT,
    "openid.claimed_id": SELECT,
  })}`;
}

/** Confirma com a Steam que a resposta é dela e devolve o SteamID64. */
export async function verifySteamLogin(params: URLSearchParams, returnTo: string): Promise<string | null> {
  const fields = [...params].filter(([key]) => key.startsWith("openid."));
  const values = new Map(fields);
  // Um campo repetido poderia ser lido de um jeito aqui e de outro pela Steam.
  if (values.size !== fields.length) return null;
  const steamId = values.get("openid.claimed_id")?.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
  const signed = values.get("openid.signed")?.split(",") ?? [];
  if (
    !steamId ||
    values.get("openid.mode") !== "id_res" ||
    values.get("openid.op_endpoint") !== OPENID ||
    values.get("openid.identity") !== values.get("openid.claimed_id") ||
    values.get("openid.return_to") !== returnTo ||
    !["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce"].every((f) => signed.includes(f))
  ) return null;
  const res = await fetch(OPENID, {
    method: "POST",
    body: new URLSearchParams([...values.set("openid.mode", "check_authentication")]),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  return res.ok && /^is_valid:true$/m.test(await res.text()) ? steamId : null;
}

/** Liga a conta. Devolve false se ela já estiver ligada a outra pessoa. */
export async function linkSteam(userId: string, steamId: string): Promise<boolean> {
  const { response } = await getJson<{ response: { players: { personaname: string; profileurl: string }[] } }>(
    "Steam",
    `${API}/ISteamUser/GetPlayerSummaries/v2/?${new URLSearchParams({ key: KEY!, steamids: steamId })}`,
  );
  const player = response.players[0];
  const values = {
    steamId,
    personaName: player?.personaname ?? steamId,
    profileUrl: player?.profileurl ?? `https://steamcommunity.com/profiles/${steamId}`,
  };
  return db.transaction(async (tx) => {
    const [owner] = await tx.select({ userId: steamAccounts.userId }).from(steamAccounts).where(eq(steamAccounts.steamId, steamId));
    if (owner) return owner.userId === userId;
    const [current] = await tx.select({ steamId: steamAccounts.steamId }).from(steamAccounts).where(eq(steamAccounts.userId, userId));
    // Trocar de conta exige desconectar antes, que é o que limpa os dados da anterior.
    if (current) return false;
    const added = await tx.insert(steamAccounts).values({ userId, ...values }).onConflictDoNothing().returning({ userId: steamAccounts.userId });
    return added.length > 0;
  });
}

/* ---------- conquistas de um jogo ---------- */

type SteamAchievement = {
  internal_name: string;
  localized_name?: string;
  localized_desc?: string;
  icon?: string;
  hidden?: boolean;
  player_percent_unlocked?: string;
};

const excluded = (column: string) => sql.raw(`excluded.${column}`);

/** Traz a lista de conquistas para o banco, se a cópia estiver velha. */
async function refreshAchievements(game: { id: number; steamAppId: number; achievementsAt: Date | null }) {
  if (game.achievementsAt && Date.now() - game.achievementsAt.getTime() < STALE_AFTER) return;
  const { response } = await getJson<{ response: { achievements?: SteamAchievement[] } }>(
    "Steam",
    `${API}/IPlayerService/GetGameAchievements/v1/?${new URLSearchParams({ appid: String(game.steamAppId), language: "brazilian" })}`,
  );
  const found = [...new Map((response.achievements ?? []).map((a) => [a.internal_name, a])).values()];
  await db.transaction(async (tx) => {
    // Alguns jogos passam de 5 mil conquistas; o Postgres aceita 65 mil parâmetros por comando.
    for (let i = 0; i < found.length; i += 1000) {
      await tx
        .insert(achievements)
        .values(
          found.slice(i, i + 1000).map((a, j) => ({
            gameId: game.id,
            key: a.internal_name,
            position: i + j,
            name: a.localized_name || a.internal_name,
            description: a.localized_desc || null,
            icon: a.icon ? `https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/${game.steamAppId}/${a.icon}` : null,
            hidden: !!a.hidden,
            percent: Number(a.player_percent_unlocked) || 0,
          })),
        )
        .onConflictDoUpdate({
          target: [achievements.gameId, achievements.key],
          set: {
            position: excluded("position"),
            name: excluded("name"),
            description: excluded("description"),
            icon: excluded("icon"),
            hidden: excluded("hidden"),
            percent: excluded("percent"),
          },
        });
    }
    // Lista vazia pode ser falha da Steam: apagar levaria junto o que cada um desbloqueou.
    if (found.length) {
      await tx.delete(achievements).where(and(eq(achievements.gameId, game.id), notInArray(achievements.key, found.map((a) => a.internal_name))));
    }
    await tx.update(games).set({ achievementsAt: new Date() }).where(eq(games.id, game.id));
  });
}

export type Achievement = Omit<typeof achievements.$inferSelect, "gameId">;
const achievementColumns = {
  key: achievements.key,
  position: achievements.position,
  name: achievements.name,
  description: achievements.description,
  icon: achievements.icon,
  hidden: achievements.hidden,
  percent: achievements.percent,
};

export async function getAchievements(gameId: number): Promise<Achievement[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(`achievements:${gameId}`);
  const [game] = await db
    .select({ id: games.id, steamAppId: games.steamAppId, achievementsAt: games.achievementsAt })
    .from(games)
    .where(eq(games.id, gameId));
  if (!game?.steamAppId) return [];
  try {
    await refreshAchievements({ ...game, steamAppId: game.steamAppId });
  } catch (e) {
    cacheLife("minutes");
    console.error("[conquistas]", e instanceof Error ? e.message : e);
  }
  return db.select(achievementColumns).from(achievements).where(eq(achievements.gameId, gameId)).orderBy(asc(achievements.position));
}

/** Quantas pessoas estão com o jogo aberto na Steam agora. */
export async function getPlayersNow(appid: number): Promise<number | null> {
  "use cache";
  cacheLife("minutes");
  try {
    const { response } = await getJson<{ response: { player_count?: number } }>(
      "Steam",
      `${API}/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`,
    );
    return response.player_count ?? null;
  } catch {
    return null;
  }
}

/** Quanto das análises da Steam é positivo, somando todos os idiomas. */
export async function getSteamReviews(appid: number): Promise<{ percent: number; total: number } | null> {
  "use cache";
  cacheLife("hours");
  try {
    const input = { ids: [{ appid }], context: { language: "brazilian", country_code: "BR" }, data_request: { include_reviews: true } };
    const { response } = await getJson<{ response: { store_items?: { reviews?: { summary_filtered?: { review_count?: number; percent_positive?: number } } }[] } }>(
      "Steam",
      `${API}/IStoreBrowseService/GetItems/v1?input_json=${encodeURIComponent(JSON.stringify(input))}`,
    );
    const summary = response.store_items?.[0]?.reviews?.summary_filtered;
    return summary?.review_count ? { percent: summary.percent_positive ?? 0, total: summary.review_count } : null;
  } catch {
    cacheLife("minutes");
    return null;
  }
}

/* ---------- sincronização ---------- */

/** Uma casa decimal, como a Steam mostra. */
export const toHours = (minutes: number) => Math.max(Math.round(minutes / 6) / 10, 0.1);

type OwnedGame = {
  appid: number;
  playtime_forever: number;
  playtime_windows_forever?: number;
  playtime_mac_forever?: number;
  playtime_linux_forever?: number;
  rtime_last_played?: number;
};

const PC = ["Windows", "macOS", "Linux"];

/** Sistema em que a pessoa mais jogou, entre os que o jogo tem. A Steam não separa as horas mais antigas. */
function systemOf(g: OwnedGame, platforms: string[]) {
  const minutes = [g.playtime_windows_forever ?? 0, g.playtime_mac_forever ?? 0, g.playtime_linux_forever ?? 0];
  const options = PC.filter((name) => platforms.includes(name));
  return options.sort((a, b) => minutes[PC.indexOf(b)] - minutes[PC.indexOf(a)])[0] ?? "Windows";
}

/** De id da Steam para id daqui, buscando no catálogo só os jogos que ainda não conhecemos. */
async function resolveGames(appids: number[]): Promise<Map<number, number>> {
  const lookup = async (ids: number[]) => {
    if (!ids.length) return [];
    return db
      .select({ id: games.id, appid: games.steamAppId })
      .from(games)
      .where(and(eq(games.source, provider.source), inArray(games.steamAppId, ids)))
      .orderBy(asc(games.id));
  };
  const known = await lookup(appids);
  const have = new Set(known.map((g) => g.appid));
  const missing = appids.filter((id) => !have.has(id));
  const found = missing.length ? await provider.fromSteam(missing) : [];
  for (let i = 0; i < found.length; i += 500) await saveGames(found.slice(i, i + 500));
  const map = new Map<number, number>();
  // Uma edição especial pode apontar para o mesmo id: vale o registro mais antigo.
  for (const g of [...known, ...(await lookup(missing))]) if (g.appid && !map.has(g.appid)) map.set(g.appid, g.id);
  return map;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Registros que só existem por causa das horas importadas: a pessoa não acrescentou nada. */
export const onlyImported = (userId: string) =>
  and(
    eq(entries.userId, userId),
    isNull(entries.status),
    isNull(entries.rating),
    isNull(entries.notes),
    // O sistema também vem da Steam.
    or(isNull(entries.platform), inArray(entries.platform, PC)),
    isNull(entries.startedAt),
    isNull(entries.finishedAt),
    eq(entries.liked, false),
    sql`exists (select 1 from ${steamGames} where ${steamGames.userId} = ${entries.userId} and ${steamGames.gameId} = ${entries.gameId} and abs(${entries.hours} - ${steamGames.minutes} / 60.0) < 0.1)`,
  );

/** Jogos que a Steam deixou de listar (viraram privados, por exemplo) saem daqui também. */
async function dropGone(tx: Tx, userId: string, gone: number[]) {
  if (!gone.length) return;
  await tx.delete(entries).where(and(onlyImported(userId), inArray(entries.gameId, gone)));
  await tx.delete(unlocks).where(and(eq(unlocks.userId, userId), inArray(unlocks.gameId, gone)));
  await tx.delete(steamGames).where(and(eq(steamGames.userId, userId), inArray(steamGames.gameId, gone)));
}

/** Lê os jogos, as horas e o sistema. As conquistas vêm depois, aos poucos, por `syncAchievements`. */
export async function syncLibrary(userId: string): Promise<void> {
  const [account] = await db.select().from(steamAccounts).where(eq(steamAccounts.userId, userId));
  if (!account) throw new SteamError("Conecte sua conta Steam primeiro.");
  if (account.syncedAt && Date.now() - account.syncedAt.getTime() < 60_000) return;

  const { response } = await getJson<{ response: { games?: OwnedGame[] } }>(
    "Steam",
    `${API}/IPlayerService/GetOwnedGames/v1/?${new URLSearchParams({ key: KEY!, steamid: account.steamId, include_played_free_games: "1" })}`,
  );
  // Com o perfil privado a resposta vem vazia, sem erro.
  if (!response.games) throw new SteamError(PRIVATE_GAMES);
  const played = response.games.filter((g) => g.playtime_forever > 0);
  const ids = await resolveGames(played.map((g) => g.appid));
  const systems = new Map(
    ids.size ? (await db.select({ id: games.id, platforms: games.platforms }).from(games).where(inArray(games.id, [...ids.values()]))).map((g) => [g.id, g.platforms]) : [],
  );
  const platformOf = new Map<number, string>();
  const owned = new Map<number, { gameId: number; minutes: number; lastPlayedAt: Date | null }>();
  for (const g of played) {
    const gameId = ids.get(g.appid);
    if (gameId && !owned.has(gameId)) {
      platformOf.set(gameId, systemOf(g, systems.get(gameId) ?? []));
      owned.set(gameId, {
        gameId,
        minutes: g.playtime_forever,
        lastPlayedAt: g.rtime_last_played ? new Date(g.rtime_last_played * 1000) : null,
      });
    }
  }

  await db.transaction(async (tx) => {
    // Trava a conta: duas abas sincronizando não se misturam, e desconectar no meio não deixa sobras.
    const [locked] = await tx.select({ userId: steamAccounts.userId }).from(steamAccounts).where(eq(steamAccounts.userId, userId)).for("update");
    if (!locked) return;
    const before = new Map((await tx.select().from(steamGames).where(eq(steamGames.userId, userId))).map((g) => [g.gameId, g]));
    const mine = new Map(
      (await tx.select({ gameId: entries.gameId, hours: entries.hours, platform: entries.platform }).from(entries).where(eq(entries.userId, userId))).map((e) => [e.gameId, e]),
    );
    const rows = [...owned.values()].map((g) => ({ userId, ...g }));
    const changed = rows.filter(({ gameId, minutes }) => {
      const previous = before.get(gameId);
      const entry = mine.get(gameId);
      // Já importado e sem registro: a pessoa tirou o jogo da conta, então ele não volta.
      if (!entry) return !previous;
      if (previous?.visibility === "private") return false;
      // As horas são da Steam, então foi no PC: falta só dizer isso.
      if (entry.hours === toHours(minutes)) return entry.platform === null;
      // Horas digitadas à mão (de um console, por exemplo) não são trocadas.
      return entry.hours === null || (!!previous && entry.hours === toHours(previous.minutes));
    });
    for (let i = 0; i < rows.length; i += 1000) {
      await tx
        .insert(steamGames)
        .values(rows.slice(i, i + 1000))
        .onConflictDoUpdate({
          target: [steamGames.userId, steamGames.gameId],
          set: {
            minutes: excluded("minutes"),
            lastPlayedAt: excluded("last_played_at"),
            // Só quem jogou mais desde a última vez pode ter conquistas novas.
            checkedAt: sql`case when ${steamGames.minutes} = excluded.minutes then ${steamGames.checkedAt} end`,
          },
        });
    }
    for (let i = 0; i < changed.length; i += 1000) {
      await tx
        .insert(entries)
        .values(
          changed.slice(i, i + 1000).map((g) => ({
            userId,
            gameId: g.gameId,
            hours: toHours(g.minutes),
            platform: platformOf.get(g.gameId),
            // A data é a da última partida, para a importação não parecer que tudo foi jogado hoje.
            updatedAt: g.lastPlayedAt ?? new Date(0),
          })),
        )
        .onConflictDoUpdate({
          target: [entries.userId, entries.gameId],
          set: { hours: excluded("hours"), platform: sql`coalesce(${entries.platform}, excluded.platform)`, updatedAt: sql`greatest(${entries.updatedAt}, excluded.updated_at)` },
        });
    }
    // O que a pessoa escondeu continua anotado, para não reaparecer se a Steam voltar a listar.
    await dropGone(tx, userId, [...before.values()].filter((g) => !owned.has(g.gameId) && g.visibility === "auto").map((g) => g.gameId));
    await tx.update(steamAccounts).set({ syncedAt: new Date() }).where(eq(steamAccounts.userId, userId));
  });
  revalidateTag(`user-stats:${userId}`, { expire: 0 });

  // Deixa os consoles de cada jogo prontos para os menus. Se falhar, são conferidos quando a pessoa abrir a lista.
  try {
    const mine = await db.select({ id: entries.gameId }).from(entries).where(eq(entries.userId, userId));
    await completePlatforms(mine.map((e) => e.id));
  } catch (e) {
    console.error("[plataformas]", e instanceof Error ? e.message : e);
  }
}

type PlayerAchievement = { apiname: string; achieved: number; unlocktime: number };

/** Conquistas que a pessoa já tem em um jogo. */
async function playerAchievements(steamId: string, appid: number): Promise<PlayerAchievement[]> {
  const res = await fetch(
    `${API}/ISteamUserStats/GetPlayerAchievements/v1/?${new URLSearchParams({ key: KEY!, steamid: steamId, appid: String(appid) })}`,
    { signal: AbortSignal.timeout(TIMEOUT) },
  );
  // 400: o jogo não tem estatísticas. 403: o perfil é privado.
  if (res.status === 400) return [];
  if (res.status === 403) throw new NotPublic();
  if (!res.ok) throw new Error(`Steam respondeu HTTP ${res.status}`);
  const { playerstats } = (await res.json()) as { playerstats: { achievements?: PlayerAchievement[] } };
  return (playerstats.achievements ?? []).filter((a) => a.achieved);
}

const BATCH = 24;
const PARALLEL = 6;

const pendingGames = (userId: string) => and(eq(steamGames.userId, userId), isNull(steamGames.checkedAt), inArray(steamGames.visibility, ["auto", "shown"]));

export async function countPending(userId: string) {
  const [row] = await db.select({ n: count() }).from(steamGames).where(pendingGames(userId));
  return row.n;
}

/** Lê as conquistas de alguns jogos, dos mais recentes para os mais antigos. O que falhar continua pendente. */
export async function syncAchievements(userId: string): Promise<void> {
  const [account] = await db.select().from(steamAccounts).where(eq(steamAccounts.userId, userId));
  if (!account) throw new SteamError("Conecte sua conta Steam primeiro.");
  const queue = await db
    .select({ id: games.id, steamAppId: games.steamAppId, achievementsAt: games.achievementsAt, minutes: steamGames.minutes })
    .from(steamGames)
    .innerJoin(games, eq(games.id, steamGames.gameId))
    .where(pendingGames(userId))
    .orderBy(sql`${steamGames.lastPlayedAt} desc nulls last`, asc(games.id))
    .limit(BATCH);

  const failures: unknown[] = [];
  const notPublic: number[] = [];
  let read = 0;
  let next = 0;
  const worker = async () => {
    for (let game = queue[next++]; game; game = queue[next++]) {
      try {
        await syncGame(userId, account.steamId, { ...game, steamAppId: game.steamAppId! });
        read++;
      } catch (e) {
        if (e instanceof NotPublic) notPublic.push(game.id);
        else failures.push(e);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  if (notPublic.length) {
    // Se o resto do perfil pode ser lido, só estes jogos é que são privados.
    if (!(await profileIsPublic(userId, account.steamId))) throw new SteamError(PRIVATE_ACHIEVEMENTS);
    await hidePrivate(userId, notPublic);
  }
  if (read || notPublic.length) revalidateTag(`user-stats:${userId}`, { expire: 0 });
  if (failures.length) console.error("[steam]", failures.length, "jogos falharam:", failures[0] instanceof Error ? failures[0].message : failures[0]);
  if (queue.length && failures.length === queue.length) throw new SteamError("A Steam não respondeu. O que falta continua na próxima sincronização.");
}

/** Tenta reler um jogo cujas conquistas já vieram antes. */
async function profileIsPublic(userId: string, steamId: string): Promise<boolean> {
  const [known] = await db
    .select({ appid: games.steamAppId })
    .from(steamGames)
    .innerJoin(games, eq(games.id, steamGames.gameId))
    .where(and(eq(steamGames.userId, userId), gt(steamGames.unlocked, 0)))
    .orderBy(sql`${steamGames.checkedAt} desc nulls last`)
    .limit(1);
  if (!known?.appid) return false;
  try {
    await playerAchievements(steamId, known.appid);
    return true;
  } catch (e) {
    if (e instanceof NotPublic) return false;
    throw e;
  }
}

async function hidePrivate(userId: string, gameIds: number[]) {
  await db.transaction(async (tx) => {
    const mine = and(eq(steamGames.userId, userId), inArray(steamGames.gameId, gameIds));
    // A pessoa pediu para mostrar: o jogo fica, sem as conquistas.
    await tx.update(steamGames).set({ checkedAt: new Date() }).where(and(mine, eq(steamGames.visibility, "shown")));
    const hidden = await tx.update(steamGames).set({ visibility: "private", unlocked: 0, total: 0 }).where(and(mine, eq(steamGames.visibility, "auto"))).returning({ id: steamGames.gameId });
    if (!hidden.length) return;
    const ids = hidden.map((g) => g.id);
    await tx.delete(unlocks).where(and(eq(unlocks.userId, userId), inArray(unlocks.gameId, ids)));
    await tx.delete(entries).where(and(onlyImported(userId), inArray(entries.gameId, ids)));
  });
}

async function syncGame(userId: string, steamId: string, game: { id: number; steamAppId: number; achievementsAt: Date | null; minutes: number }) {
  await refreshAchievements(game);
  const known = new Set((await db.select({ key: achievements.key }).from(achievements).where(eq(achievements.gameId, game.id))).map((a) => a.key));
  const mine = known.size ? (await playerAchievements(steamId, game.steamAppId)).filter((a) => known.has(a.apiname)) : [];
  await db.transaction(async (tx) => {
    // Se a conta foi desconectada no meio do caminho, a linha não existe mais e nada é gravado.
    const [updated] = await tx
      .update(steamGames)
      .set({ unlocked: mine.length, total: known.size, checkedAt: new Date() })
      .where(and(eq(steamGames.userId, userId), eq(steamGames.gameId, game.id), eq(steamGames.minutes, game.minutes), inArray(steamGames.visibility, ["auto", "shown"])))
      .returning({ gameId: steamGames.gameId });
    if (!updated) return;
    await tx.delete(unlocks).where(and(eq(unlocks.userId, userId), eq(unlocks.gameId, game.id)));
    for (let i = 0; i < mine.length; i += 1000) {
      await tx.insert(unlocks).values(
        mine.slice(i, i + 1000).map((a) => ({
          userId,
          gameId: game.id,
          key: a.apiname,
          unlockedAt: a.unlocktime ? new Date(a.unlocktime * 1000) : null,
        })),
      );
    }
  });
}
