import "server-only";
import type { games } from "@/db/schema";
import type { SortKey } from "@/lib/shared";

/** Um jogo pronto para gravar em `games`. Com `id`, ele já veio do banco. */
export type ExternalGame = Omit<typeof games.$inferInsert, "id"> & { id?: number };

export type BrowseParams = {
  query?: string;
  genre?: string;
  platform?: string;
  /** Nome exato de quem desenvolveu ou publicou. */
  company?: string;
  sort: SortKey;
  page: number;
};
/** `partial`: uma das fontes falhou, então o resultado não deve ficar muito tempo em cache. */
export type BrowseResult = { games: ExternalGame[]; more: boolean; partial?: boolean };

export const PAGE_SIZE = 42;
export const TIMEOUT = 10_000;
/** A Wikimedia dá um limite bem maior a quem informa um contato (CATALOG_CONTACT). */
export const USER_AGENT = `game-catalog/1.0${process.env.CATALOG_CONTACT ? ` (${process.env.CATALOG_CONTACT})` : ""}`;

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export async function getJson<T>(service: string, url: string | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`${service} respondeu HTTP ${res.status}`);
  return res.json() as Promise<T>;
}
