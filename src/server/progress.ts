import "server-only";
import { and, count, countDistinct, eq, gt, isNotNull, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { entries, listItems, lists, logs, steamGames } from "@/db/schema";
import { progressOf } from "@/lib/progress";
import { isPlatinum } from "./achievements";
import { getFriendIds } from "./queries";

/** XP, nível e missões de alguém. */
export async function getPlayer(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-stats:${userId}`, `friends:${userId}`);
  const fullLists = db
    .select({ id: lists.id })
    .from(lists)
    .innerJoin(listItems, eq(listItems.listId, lists.id))
    .where(and(eq(lists.userId, userId), eq(lists.isPublic, true)))
    .groupBy(lists.id)
    .having(sql`count(*) >= 3`)
    .as("full_lists");
  const [[mine], [reviews], [platinums], [made], friends] = await Promise.all([
    db
      .select({
        games: sql<number>`(count(*) filter (where ${or(isNotNull(entries.status), isNotNull(entries.rating), gt(entries.hours, 0))}))::int`,
        rated: count(entries.rating),
        liked: sql<number>`(count(*) filter (where ${entries.liked}))::int`,
        completed: sql<number>`(count(*) filter (where ${entries.status} = 'completed'))::int`,
      })
      .from(entries)
      .where(eq(entries.userId, userId)),
    // Várias reviews do mesmo jogo contam uma vez.
    db.select({ n: countDistinct(logs.gameId) }).from(logs).where(and(eq(logs.userId, userId), isNotNull(logs.body))),
    db.select({ n: count() }).from(steamGames).where(and(eq(steamGames.userId, userId), isPlatinum)),
    db.select({ n: count() }).from(fullLists),
    getFriendIds(userId),
  ]);
  return progressOf({ ...mine, reviewed: reviews.n, platinums: platinums.n, lists: made.n, friends: friends.length });
}
