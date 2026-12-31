"use server";

import { and, count, eq, gt, inArray, isNotNull, isNull, max, ne, or, sql } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import {
  account,
  activities,
  avatars,
  comments,
  entries,
  favorites,
  friendships,
  likes,
  listItems,
  lists,
  logs,
  games,
  notifications,
  steamAccounts,
  steamGames,
  unlocks,
  user,
} from "@/db/schema";
import { MAX_FAVORITES, platformChoices, STATUSES } from "@/lib/shared";
import { auth, canChooseUsername, getSignInMethods, getViewer, type Viewer } from "./auth";
import { bannerImages } from "./queries";
import { onlyImported, toHours } from "./steam";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Mensagem que pode ser mostrada para quem está usando. */
class UserError extends Error {}

/** Toda ação passa por aqui: exige login, valida a entrada e converte falhas em mensagem. */
async function act<S extends z.ZodType, T extends object>(
  schema: S,
  input: unknown,
  fn: (data: z.output<S>, viewer: Viewer) => Promise<T | void>,
): Promise<Result<T>> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Entre na sua conta para fazer isso." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  try {
    const result = await fn(parsed.data, viewer);
    refresh();
    return { ok: true, ...(result as T) };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("[ação]", e);
    return { ok: false, error: "Não foi possível salvar. Tente de novo." };
  }
}

const id = z.number().int().positive();
const userId = z.string().min(1).max(64);
const day = z.iso.date("Data inválida.");
const status = z.enum(STATUSES);
const rating = z.number().int().min(1).max(10);
const optionalText = (limit: number, label: string) =>
  z.string().trim().max(limit, `${label}: máximo de ${limit} caracteres.`).transform((v) => v || null);

function touchProfile(viewer: Viewer) {
  updateTag(`user:${viewer.username.toLowerCase()}`);
  updateTag(`session:${viewer.id}`);
  updateTag("community");
}

function touchFriends(viewer: Viewer, otherId: string) {
  updateTag(`friends:${viewer.id}`);
  updateTag(`friends:${otherId}`);
}

function touchGame(viewer: Viewer, gameId: number) {
  updateTag(`game-stats:${gameId}`);
  updateTag(`user-stats:${viewer.id}`);
  updateTag("community");
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function notify(tx: Tx, values: typeof notifications.$inferInsert) {
  if (values.userId !== values.actorId) await tx.insert(notifications).values(values);
}

/** Só dá para ter jogado onde o jogo saiu. O que já estava salvo continua valendo. */
async function checkPlatform(tx: Tx, gameId: number, platform: string | null | undefined, before: string | null | undefined) {
  if (!platform || platform === before) return;
  const [game] = await tx.select({ platforms: games.platforms }).from(games).where(eq(games.id, gameId));
  if (game && !platformChoices(game.platforms).includes(platform)) throw new UserError(`Este jogo não saiu para ${platform}.`);
}

/* ---------- biblioteca ---------- */

const entryPatch = z.object({
  gameId: id,
  status: status.nullable().optional(),
  rating: rating.nullable().optional(),
  liked: z.boolean().optional(),
  hours: z.number().min(0, "Horas não podem ser negativas.").max(100_000, "Horas demais.").nullable().optional(),
  platform: optionalText(40, "Plataforma").nullable().optional(),
  startedAt: day.nullable().optional(),
  finishedAt: day.nullable().optional(),
  notes: optionalText(2000, "Notas").nullable().optional(),
  /** Dia atual no fuso do navegador, para preencher início e fim. */
  today: day.optional(),
});

export async function setEntry(input: z.input<typeof entryPatch>) {
  return act(entryPatch, input, async ({ gameId, today, ...patch }, viewer) => {
    await db.transaction(async (tx) => {
      const mine = and(eq(entries.userId, viewer.id), eq(entries.gameId, gameId));
      const [before] = await tx.select().from(entries).where(mine).for("update");
      await checkPlatform(tx, gameId, patch.platform, before?.platform);
      const statusChanged = patch.status !== undefined && patch.status !== (before?.status ?? null);

      if (statusChanged && today) {
        if (patch.status === "playing" && !before?.startedAt) patch.startedAt ??= today;
        if (patch.status === "completed" && !before?.finishedAt) patch.finishedAt ??= today;
      }
      const startedAt = patch.startedAt !== undefined ? patch.startedAt : before?.startedAt;
      const finishedAt = patch.finishedAt !== undefined ? patch.finishedAt : before?.finishedAt;
      if (startedAt && finishedAt && finishedAt < startedAt) throw new UserError("O fim não pode ser antes do início.");

      await tx
        .insert(entries)
        .values({ userId: viewer.id, gameId, ...patch })
        .onConflictDoUpdate({ target: [entries.userId, entries.gameId], set: { ...patch, updatedAt: new Date() } });

      if (patch.status || patch.rating) await showAgain(tx, viewer, gameId);

      if (statusChanged) {
        // Trocas em sequência viram uma atividade só, sem encher o feed dos amigos.
        await tx
          .delete(activities)
          .where(
            and(
              eq(activities.userId, viewer.id),
              eq(activities.gameId, gameId),
              eq(activities.type, "status"),
              patch.status ? gt(activities.createdAt, sql`now() - interval '1 hour'`) : undefined,
            ),
          );
        if (patch.status) {
          await tx.insert(activities).values({ userId: viewer.id, type: "status", status: patch.status, gameId });
        }
      }
    });
    touchGame(viewer, gameId);
  });
}

const gameIds = z.array(id).min(1, "Escolha pelo menos um jogo.").max(2000, "Escolha menos jogos de cada vez.");

/** Tira jogos da conta: coleção, favoritos, banner e conquistas. Reviews e diário ficam, porque têm exclusão própria. */
export async function removeGames(input: number[]) {
  return act(gameIds, input, async (ids, viewer) => {
    await db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, viewer.id)).for("update");
      await tx.delete(entries).where(and(eq(entries.userId, viewer.id), inArray(entries.gameId, ids)));
      await tx.delete(favorites).where(and(eq(favorites.userId, viewer.id), inArray(favorites.gameId, ids)));
      await tx.delete(activities).where(and(eq(activities.userId, viewer.id), inArray(activities.gameId, ids), eq(activities.type, "status")));
      await tx.update(user).set({ bannerGameId: null, bannerUrl: null }).where(and(eq(user.id, viewer.id), inArray(user.bannerGameId, ids)));
      await tx.delete(unlocks).where(and(eq(unlocks.userId, viewer.id), inArray(unlocks.gameId, ids)));
      // A linha da Steam fica marcada, para a próxima sincronização não trazer o jogo de volta.
      await tx
        .update(steamGames)
        .set({ visibility: "hidden", unlocked: 0, total: 0, checkedAt: null })
        .where(and(eq(steamGames.userId, viewer.id), inArray(steamGames.gameId, ids)));
    });
    for (const gameId of ids) updateTag(`game-stats:${gameId}`);
    updateTag(`user-stats:${viewer.id}`);
    touchProfile(viewer);
  });
}

const clearInput = z.object({
  /** Apaga também o diário e as reviews. */
  logs: z.boolean(),
  /** Deixa a Steam trazer os jogos de novo, como na primeira conexão. */
  reimport: z.boolean(),
});

/** Esvazia a coleção de uma vez. Listas e amizades não mudam. */
export async function clearGames(input: z.input<typeof clearInput>) {
  return act(clearInput, input, async (options, viewer) => {
    const touched = await db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, viewer.id)).for("update");
      const gone = await tx.delete(entries).where(eq(entries.userId, viewer.id)).returning({ gameId: entries.gameId });
      await tx.delete(favorites).where(eq(favorites.userId, viewer.id));
      await tx.delete(activities).where(and(eq(activities.userId, viewer.id), eq(activities.type, "status")));
      // As atividades, curtidas e comentários de cada registro saem junto com ele.
      if (options.logs) gone.push(...(await tx.delete(logs).where(eq(logs.userId, viewer.id)).returning({ gameId: logs.gameId })));
      await tx.update(user).set({ bannerGameId: null, bannerUrl: null }).where(eq(user.id, viewer.id));
      await tx.delete(unlocks).where(eq(unlocks.userId, viewer.id));
      if (options.reimport) {
        // O que a pessoa já tinha escondido um por um continua escondido.
        await tx.delete(steamGames).where(and(eq(steamGames.userId, viewer.id), ne(steamGames.visibility, "hidden")));
        await tx.update(steamAccounts).set({ syncedAt: null }).where(eq(steamAccounts.userId, viewer.id));
      } else {
        await tx.update(steamGames).set({ visibility: "hidden", unlocked: 0, total: 0, checkedAt: null }).where(eq(steamGames.userId, viewer.id));
      }
      return new Set(gone.map((g) => g.gameId));
    });
    for (const gameId of touched) updateTag(`game-stats:${gameId}`);
    updateTag(`user-stats:${viewer.id}`);
    touchProfile(viewer);
  });
}

const isHidden = inArray(steamGames.visibility, ["hidden", "private"]);

/** Traz de volta jogos da Steam que estavam escondidos. As conquistas vêm na próxima sincronização. */
export async function showGames(input: number[]) {
  return act(gameIds, input, async (ids, viewer) => {
    await db.transaction(async (tx) => {
      const back = await tx
        .update(steamGames)
        .set({ visibility: "shown", checkedAt: null })
        .where(and(eq(steamGames.userId, viewer.id), inArray(steamGames.gameId, ids), isHidden))
        .returning({ gameId: steamGames.gameId, minutes: steamGames.minutes, lastPlayedAt: steamGames.lastPlayedAt });
      if (!back.length) throw new UserError("Esses jogos já estão aparecendo.");
      await tx
        .insert(entries)
        .values(back.map((g) => ({ userId: viewer.id, gameId: g.gameId, hours: toHours(g.minutes), updatedAt: g.lastPlayedAt ?? new Date(0) })))
        .onConflictDoNothing();
    });
    for (const gameId of ids) updateTag(`game-stats:${gameId}`);
    updateTag(`user-stats:${viewer.id}`);
    updateTag("community");
  });
}

/** Quem dá status, nota ou registra um jogo escondido quer vê-lo de novo. */
async function showAgain(tx: Tx, viewer: Viewer, gameId: number) {
  const [back] = await tx
    .update(steamGames)
    .set({ visibility: "shown", checkedAt: null })
    .where(and(eq(steamGames.userId, viewer.id), eq(steamGames.gameId, gameId), isHidden))
    .returning({ minutes: steamGames.minutes });
  if (!back) return;
  await tx
    .update(entries)
    .set({ hours: toHours(back.minutes) })
    .where(and(eq(entries.userId, viewer.id), eq(entries.gameId, gameId), isNull(entries.hours)));
}

const favoriteIds = z
  .array(id)
  .max(MAX_FAVORITES, `Você pode ter até ${MAX_FAVORITES} favoritos.`)
  .refine((ids) => new Set(ids).size === ids.length, "Jogo repetido nos favoritos.");

export async function setFavorites(gameIds: number[]) {
  return act(favoriteIds, gameIds, async (ids, viewer) => {
    await db.transaction(async (tx) => {
      // Trava a linha do usuário: duas trocas simultâneas não se misturam.
      await tx.select({ id: user.id }).from(user).where(eq(user.id, viewer.id)).for("update");
      await tx.delete(favorites).where(eq(favorites.userId, viewer.id));
      if (ids.length) {
        await tx.insert(favorites).values(ids.map((gameId, position) => ({ userId: viewer.id, gameId, position })));
      }
    });
  });
}

/* ---------- diário e reviews ---------- */

const logInput = z.object({
  id: id.optional(),
  gameId: id,
  playedOn: day.nullable(),
  rating: rating.nullable(),
  liked: z.boolean(),
  replay: z.boolean(),
  spoilers: z.boolean(),
  body: optionalText(20_000, "Review"),
  status: status.optional(),
  /** Fica na coleção, junto com horas e datas. */
  platform: optionalText(40, "Plataforma").optional(),
});

export async function saveLog(input: z.input<typeof logInput>): Promise<Result<{ id: number }>> {
  return act(logInput, input, async ({ id: logId, gameId, status, platform, ...values }, viewer) => {
    const saved = await db.transaction(async (tx) => {
      if (logId) {
        const [updated] = await tx
          .update(logs)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(logs.id, logId), eq(logs.userId, viewer.id), eq(logs.gameId, gameId)))
          .returning({ id: logs.id });
        if (!updated) throw new UserError("Este registro não existe mais.");
        return updated.id;
      }
      if (platform) {
        const [mine] = await tx.select({ platform: entries.platform }).from(entries).where(and(eq(entries.userId, viewer.id), eq(entries.gameId, gameId)));
        await checkPlatform(tx, gameId, platform, mine?.platform);
      }
      const [created] = await tx.insert(logs).values({ ...values, gameId, userId: viewer.id }).returning({ id: logs.id });
      const entry = {
        ...(status && { status }),
        ...(platform !== undefined && { platform }),
        ...(values.rating !== null && { rating: values.rating }),
        ...(status === "completed" && values.playedOn && { finishedAt: values.playedOn }),
        liked: values.liked,
      };
      await tx
        .insert(entries)
        .values({ userId: viewer.id, gameId, ...entry })
        .onConflictDoUpdate({ target: [entries.userId, entries.gameId], set: { ...entry, updatedAt: new Date() } });
      await showAgain(tx, viewer, gameId);
      await tx.insert(activities).values({ userId: viewer.id, type: "log", gameId, logId: created.id });
      return created.id;
    });
    touchGame(viewer, gameId);
    return { id: saved };
  });
}

export async function deleteLog(logId: number) {
  return act(id, logId, async (logId, viewer) => {
    const [gone] = await db
      .delete(logs)
      .where(and(eq(logs.id, logId), eq(logs.userId, viewer.id)))
      .returning({ gameId: logs.gameId });
    if (!gone) throw new UserError("Este registro não existe mais.");
    touchGame(viewer, gone.gameId);
  });
}

/* ---------- curtidas e comentários ---------- */

const target = z.union([z.object({ logId: id }).strict(), z.object({ listId: id }).strict()]);
export type Target = z.infer<typeof target>;

/** Dono do alvo, se quem está logado puder vê-lo. */
async function targetOwner(t: Target, viewer: Viewer): Promise<string> {
  const [row] =
    "logId" in t
      ? await db.select({ userId: logs.userId }).from(logs).where(eq(logs.id, t.logId))
      : await db
          .select({ userId: lists.userId })
          .from(lists)
          .where(and(eq(lists.id, t.listId), or(eq(lists.isPublic, true), eq(lists.userId, viewer.id))));
  if (!row) throw new UserError("Este conteúdo não existe mais.");
  return row.userId;
}

const likeInput = z.object({ target, liked: z.boolean() });

export async function setLike(input: z.input<typeof likeInput>) {
  return act(likeInput, input, async ({ target: t, liked }, viewer) => {
    const owner = await targetOwner(t, viewer);
    await db.transaction(async (tx) => {
      if (liked) {
        const added = await tx.insert(likes).values({ userId: viewer.id, ...t }).onConflictDoNothing().returning({ id: likes.id });
        if (added.length) await notify(tx, { userId: owner, actorId: viewer.id, type: "like", ...t });
        return;
      }
      const on = "logId" in t ? eq(likes.logId, t.logId) : eq(likes.listId, t.listId);
      const notified = "logId" in t ? eq(notifications.logId, t.logId) : eq(notifications.listId, t.listId);
      await tx.delete(likes).where(and(eq(likes.userId, viewer.id), on));
      await tx.delete(notifications).where(and(eq(notifications.actorId, viewer.id), eq(notifications.type, "like"), notified));
    });
    updateTag("community");
  });
}

const commentInput = z.object({
  target,
  body: z.string().trim().min(1, "Escreva alguma coisa.").max(2000, "Máximo de 2000 caracteres."),
});

export async function addComment(input: z.input<typeof commentInput>) {
  return act(commentInput, input, async ({ target: t, body }, viewer) => {
    const owner = await targetOwner(t, viewer);
    await db.transaction(async (tx) => {
      const [comment] = await tx.insert(comments).values({ userId: viewer.id, body, ...t }).returning({ id: comments.id });
      await notify(tx, { userId: owner, actorId: viewer.id, type: "comment", commentId: comment.id, ...t });
    });
    updateTag("community");
  });
}

export async function deleteComment(commentId: number) {
  return act(id, commentId, async (commentId, viewer) => {
    await db.delete(comments).where(and(eq(comments.id, commentId), eq(comments.userId, viewer.id)));
    updateTag("community");
  });
}

/* ---------- listas ---------- */

const listInput = z.object({
  id: id.optional(),
  title: z.string().trim().min(1, "Dê um nome para a lista.").max(120, "Nome: máximo de 120 caracteres."),
  description: optionalText(3000, "Descrição"),
  ranked: z.boolean(),
  isPublic: z.boolean(),
  items: z
    .array(z.object({ gameId: id, note: optionalText(500, "Comentário do jogo") }))
    .max(500, "Uma lista pode ter até 500 jogos.")
    .refine((items) => new Set(items.map((i) => i.gameId)).size === items.length, "Há jogos repetidos na lista."),
});

export async function saveList(input: z.input<typeof listInput>): Promise<Result<{ id: number }>> {
  return act(listInput, input, async ({ id: listId, items, ...values }, viewer) => {
    const saved = await db.transaction(async (tx) => {
      let current = listId;
      if (current) {
        const [updated] = await tx
          .update(lists)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(lists.id, current), eq(lists.userId, viewer.id)))
          .returning({ id: lists.id });
        if (!updated) throw new UserError("Esta lista não existe mais.");
        await tx.delete(listItems).where(eq(listItems.listId, current));
      } else {
        const [created] = await tx.insert(lists).values({ ...values, userId: viewer.id }).returning({ id: lists.id });
        current = created.id;
        await tx.insert(activities).values({ userId: viewer.id, type: "list", listId: current });
      }
      if (items.length) {
        await tx.insert(listItems).values(items.map((item, position) => ({ listId: current, position, ...item })));
      }
      return current;
    });
    for (const item of items) updateTag(`game-stats:${item.gameId}`);
    return { id: saved };
  });
}

const addToListInput = z.object({ listId: id, gameId: id });

export async function addToList(input: z.input<typeof addToListInput>) {
  return act(addToListInput, input, async ({ listId, gameId }, viewer) => {
    await db.transaction(async (tx) => {
      const [list] = await tx
        .select({ id: lists.id })
        .from(lists)
        .where(and(eq(lists.id, listId), eq(lists.userId, viewer.id)))
        .for("update");
      if (!list) throw new UserError("Esta lista não existe mais.");
      const [size] = await tx
        .select({ n: count(), last: max(listItems.position) })
        .from(listItems)
        .where(eq(listItems.listId, listId));
      if (size.n >= 500) throw new UserError("Uma lista pode ter até 500 jogos.");
      const added = await tx
        .insert(listItems)
        .values({ listId, gameId, position: (size.last ?? -1) + 1 })
        .onConflictDoNothing()
        .returning({ gameId: listItems.gameId });
      if (!added.length) throw new UserError("Este jogo já está na lista.");
      await tx.update(lists).set({ updatedAt: new Date() }).where(eq(lists.id, listId));
    });
    updateTag(`game-stats:${gameId}`);
  });
}

export async function deleteList(listId: number) {
  return act(id, listId, async (listId, viewer) => {
    const items = await db.select({ gameId: listItems.gameId }).from(listItems).where(eq(listItems.listId, listId));
    const gone = await db
      .delete(lists)
      .where(and(eq(lists.id, listId), eq(lists.userId, viewer.id)))
      .returning({ id: lists.id });
    if (!gone.length) throw new UserError("Esta lista não existe mais.");
    for (const item of items) updateTag(`game-stats:${item.gameId}`);
  });
}

/* ---------- amigos ---------- */

const between = (a: string, b: string) =>
  or(
    and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
    and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)),
  );

/** Envia um convite; se a outra pessoa já tinha convidado, aceita. */
export async function addFriend(otherId: string) {
  return act(userId, otherId, async (otherId, viewer) => {
    if (otherId === viewer.id) throw new UserError("Você não pode adicionar a si mesmo.");
    await db.transaction(async (tx) => {
      const accepted = await tx
        .update(friendships)
        .set({ status: "accepted" })
        .where(
          and(
            eq(friendships.requesterId, otherId),
            eq(friendships.addresseeId, viewer.id),
            eq(friendships.status, "pending"),
          ),
        )
        .returning({ id: friendships.id });
      if (accepted.length) {
        await tx.insert(activities).values([
          { userId: viewer.id, type: "friend", otherUserId: otherId },
          { userId: otherId, type: "friend", otherUserId: viewer.id },
        ]);
        await notify(tx, { userId: otherId, actorId: viewer.id, type: "friend_accept" });
        return;
      }
      const requested = await tx
        .insert(friendships)
        .values({ requesterId: viewer.id, addresseeId: otherId })
        .onConflictDoNothing()
        .returning({ id: friendships.id });
      if (requested.length) await notify(tx, { userId: otherId, actorId: viewer.id, type: "friend_request" });
    });
    touchFriends(viewer, otherId);
  });
}

/** Desfaz a amizade, cancela um convite enviado ou recusa um recebido. */
export async function removeFriend(otherId: string) {
  return act(userId, otherId, async (otherId, viewer) => {
    await db.transaction(async (tx) => {
      await tx.delete(friendships).where(between(viewer.id, otherId));
      await tx
        .delete(notifications)
        .where(
          and(
            inArray(notifications.type, ["friend_request", "friend_accept"]),
            or(
              and(eq(notifications.userId, viewer.id), eq(notifications.actorId, otherId)),
              and(eq(notifications.userId, otherId), eq(notifications.actorId, viewer.id)),
            ),
          ),
        );
      await tx
        .delete(activities)
        .where(
          and(
            eq(activities.type, "friend"),
            or(
              and(eq(activities.userId, viewer.id), eq(activities.otherUserId, otherId)),
              and(eq(activities.userId, otherId), eq(activities.otherUserId, viewer.id)),
            ),
          ),
        );
    });
    touchFriends(viewer, otherId);
  });
}

/* ---------- notificações e perfil ---------- */

export async function markNotificationsRead() {
  return act(z.undefined(), undefined, async (_, viewer) => {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, viewer.id), isNull(notifications.readAt)));
  });
}

const profileInput = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(50, "Nome: máximo de 50 caracteres."),
  bio: optionalText(500, "Bio"),
  location: optionalText(60, "Local"),
  website: optionalText(200, "Site").refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), "O site precisa começar com http:// ou https://."),
});

export async function updateProfile(input: z.input<typeof profileInput>) {
  return act(profileInput, input, async (values, viewer) => {
    await db.update(user).set({ ...values, updatedAt: new Date() }).where(eq(user.id, viewer.id));
    touchProfile(viewer);
  });
}

const usernameInput = z
  .string()
  .trim()
  .min(3, "O nome de usuário precisa de pelo menos 3 caracteres.")
  .max(20, "O nome de usuário pode ter até 20 caracteres.")
  .regex(/^[a-zA-Z0-9_]+$/, "O nome de usuário só aceita letras, números e _.");

/** Primeira entrada pelo Google: troca o nome de usuário provisório. */
export async function chooseUsername(input: string) {
  return act(usernameInput, input, async (chosen, viewer) => {
    if (!(await canChooseUsername(viewer.id))) throw new UserError("O nome de usuário só pode ser escolhido ao criar a conta.");
    const username = chosen.toLowerCase();
    const [taken] = await db.select({ id: user.id }).from(user).where(and(eq(user.username, username), ne(user.id, viewer.id)));
    if (taken) throw new UserError("Esse nome de usuário já está em uso.");
    await db.update(user).set({ username, displayUsername: chosen, name: chosen, updatedAt: new Date() }).where(eq(user.id, viewer.id));
    touchProfile(viewer);
    updateTag(`user:${username}`);
  });
}

/** Desvincula o Google, desde que ainda dê para entrar com senha. */
export async function unlinkGoogle() {
  return act(z.undefined(), undefined, async (_, viewer) => {
    await db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, viewer.id)).for("update");
      const [password] = await tx
        .select({ id: account.id })
        .from(account)
        .where(and(eq(account.userId, viewer.id), eq(account.providerId, "credential"), isNotNull(account.password)));
      if (!password) throw new UserError("Crie uma senha antes, para não perder o acesso à conta.");
      await tx.delete(account).where(and(eq(account.userId, viewer.id), eq(account.providerId, "google")));
    });
  });
}

/** Para quem entrou só pelo Google. Trocar uma senha que já existe exige a atual, em outro formulário. */
export async function createPassword(input: string) {
  return act(z.string().min(8, "A senha precisa de pelo menos 8 caracteres.").max(128, "A senha pode ter até 128 caracteres."), input, async (newPassword, viewer) => {
    if ((await getSignInMethods(viewer.id)).password) throw new UserError("Sua conta já tem senha. Recarregue a página para trocá-la.");
    await auth.api.setPassword({ body: { newPassword }, headers: await headers() });
  });
}

const bannerInput = z
  .object({ gameId: id, url: z.string().max(500), position: z.number().int().min(0).max(100) })
  .nullable();

/** O banner é só uma referência à imagem de um jogo da conta: nada é enviado nem guardado aqui. */
export async function setBanner(input: z.input<typeof bannerInput>) {
  return act(bannerInput, input, async (banner, viewer) => {
    if (banner) {
      const [game] = await db
        .select({ backdropUrl: games.backdropUrl, screenshots: games.screenshots })
        .from(entries)
        .innerJoin(games, eq(games.id, entries.gameId))
        .where(and(eq(entries.userId, viewer.id), eq(entries.gameId, banner.gameId)));
      if (!game) throw new UserError("Escolha um jogo que esteja na sua conta.");
      if (!bannerImages(game).includes(banner.url)) throw new UserError("Essa imagem não está mais disponível. Escolha outra.");
    }
    await db
      .update(user)
      .set({
        bannerGameId: banner?.gameId ?? null,
        bannerUrl: banner?.url ?? null,
        ...(banner && { bannerPosition: banner.position }),
        updatedAt: new Date(),
      })
      .where(eq(user.id, viewer.id));
    touchProfile(viewer);
  });
}

/** Desliga a Steam e apaga o que veio dela, menos o que a pessoa completou à mão. */
export async function unlinkSteam() {
  return act(z.undefined(), undefined, async (_, viewer) => {
    await db.transaction(async (tx) => {
      await tx.delete(steamAccounts).where(eq(steamAccounts.userId, viewer.id));
      // Jogos que só têm as horas importadas saem da coleção.
      await tx.delete(entries).where(onlyImported(viewer.id));
      await tx.delete(unlocks).where(eq(unlocks.userId, viewer.id));
      // Fica só a marca do que foi escondido, para não reaparecer se a pessoa conectar de novo.
      await tx.delete(steamGames).where(and(eq(steamGames.userId, viewer.id), ne(steamGames.visibility, "hidden")));
    });
    updateTag(`user-stats:${viewer.id}`);
    updateTag("community");
  });
}

const avatarInput = z
  .string()
  .max(300_000, "Imagem grande demais.")
  .regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/, "Formato de imagem não aceito.")
  .nullable();

export async function saveAvatar(dataUrl: string | null) {
  return act(avatarInput, dataUrl, async (dataUrl, viewer) => {
    await db.transaction(async (tx) => {
      if (dataUrl) {
        const [head, base64] = dataUrl.split(",");
        const mime = head.slice("data:".length, head.indexOf(";"));
        await tx
          .insert(avatars)
          .values({ userId: viewer.id, mime, base64 })
          .onConflictDoUpdate({ target: avatars.userId, set: { mime, base64 } });
      } else {
        await tx.delete(avatars).where(eq(avatars.userId, viewer.id));
      }
      const image = dataUrl ? `/api/avatar/${viewer.id}?v=${Date.now()}` : null;
      await tx.update(user).set({ image, updatedAt: new Date() }).where(eq(user.id, viewer.id));
    });
    touchProfile(viewer);
  });
}
