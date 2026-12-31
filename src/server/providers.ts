import "server-only";
import { and, eq, gt, inArray } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { db } from "@/db";
import { games } from "@/db/schema";
import { distance, GENRES, normalize, PLATFORMS } from "@/lib/shared";
import { type BrowseParams, type BrowseResult, type ExternalGame, getJson, PAGE_SIZE, slugify, TIMEOUT } from "./external";
import { getWikidataGame, searchWikidata, type WikidataGame, wikidataCompanies, withCovers } from "./wikidata";

interface Provider {
  label: string;
  /** Como ficam gravados os jogos que têm versão na Steam. */
  source: "igdb" | "steam";
  browse(params: BrowseParams, limit?: number): Promise<BrowseResult>;
  /** Empresas cujo nome contém o texto. */
  companies(query: string): Promise<string[]>;
  /** Parte da busca que responde antes do resto, se houver. */
  quick?(query: string, limit: number): Promise<ExternalGame[]>;
  /** Com alguns filtros só existe a ordem por popularidade. */
  canSort(params: Pick<BrowseParams, "platform">): boolean;
  /** Jogos do catálogo que correspondem a estes ids da Steam. */
  fromSteam(appids: number[]): Promise<ExternalGame[]>;
}

export const STALE_AFTER = 7 * 24 * 60 * 60 * 1000;
function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}
const day = (unix?: number) => (unix ? new Date(unix * 1000).toISOString().slice(0, 10) : null);

/* ---------- IGDB ---------- */

type IgdbGame = {
  id: number;
  name: string;
  slug: string;
  summary?: string;
  first_release_date?: number;
  total_rating?: number;
  cover?: { image_id: string };
  artworks?: { image_id: string }[];
  screenshots?: { image_id: string }[];
  genres?: { name: string }[];
  platforms?: { id: number; name: string }[];
  external_games?: { uid?: string; external_game_source?: number }[];
  involved_companies?: { developer: boolean; publisher: boolean; company?: { name: string } }[];
};

const IGDB_FIELDS =
  "fields name,slug,summary,first_release_date,total_rating,cover.image_id,artworks.image_id,screenshots.image_id," +
  "genres.name,platforms.name,involved_companies.developer,involved_companies.publisher," +
  "involved_companies.company.name,external_games.uid,external_games.external_game_source;";
const IGDB_STEAM = 1;
// Jogo principal, expansão independente, remake, remaster e versão expandida.
const IGDB_BASE = "version_parent = null & game_type = (0,4,8,9,10)";
const igdbImage = (id: string, size: string) => `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg`;

let igdbToken: { value: string; expires: number } | null = null;

async function getIgdbToken() {
  if (igdbToken && igdbToken.expires > Date.now()) return igdbToken.value;
  const res = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.IGDB_CLIENT_ID!,
      client_secret: process.env.IGDB_CLIENT_SECRET!,
      grant_type: "client_credentials",
    }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`Falha ao autenticar no IGDB (HTTP ${res.status}). Confira IGDB_CLIENT_ID e IGDB_CLIENT_SECRET.`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  igdbToken = { value: data.access_token, expires: Date.now() + (data.expires_in - 300) * 1000 };
  return igdbToken.value;
}

async function igdbQuery<T>(endpoint: "games" | "companies", body: string): Promise<T[]> {
  const res = await fetch(`https://api.igdb.com/v4/${endpoint}`, {
    method: "POST",
    headers: { "Client-ID": process.env.IGDB_CLIENT_ID!, Authorization: `Bearer ${await getIgdbToken()}` },
    body,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (res.status === 401) igdbToken = null;
  if (!res.ok) throw new Error(`IGDB respondeu HTTP ${res.status}`);
  return res.json() as Promise<T[]>;
}

/** Texto que pode ir entre aspas numa consulta. */
const igdbText = (s: string) => s.replace(/["\\;*]/g, " ").trim();

async function igdbGames(body: string): Promise<ExternalGame[]> {
  return (await igdbQuery<IgdbGame>("games", `${IGDB_FIELDS} ${body}`)).map((g) => {
    const companies = (role: "developer" | "publisher") =>
      (g.involved_companies ?? []).filter((c) => c[role] && c.company).map((c) => c.company!.name);
    const backdrop = g.artworks?.[0] ?? g.screenshots?.[0];
    return {
      source: "igdb",
      externalId: g.id,
      slug: g.slug,
      name: g.name,
      summary: g.summary ?? null,
      releaseDate: day(g.first_release_date),
      coverUrl: g.cover ? igdbImage(g.cover.image_id, "cover_big_2x") : null,
      backdropUrl: backdrop ? igdbImage(backdrop.image_id, "1080p") : null,
      genres: g.genres?.map((x) => x.name) ?? [],
      platforms: [...new Set(g.platforms?.map((x) => PLATFORMS.find((p) => p.igdb.includes(x.id))?.label ?? x.name))],
      developers: companies("developer"),
      publishers: companies("publisher"),
      screenshots: g.screenshots?.slice(0, 8).map((s) => igdbImage(s.image_id, "720p")) ?? [],
      externalScore: g.total_rating ? Math.round(g.total_rating) : null,
      steamAppId: Number(g.external_games?.find((x) => x.external_game_source === IGDB_STEAM)?.uid) || null,
    };
  });
}

const igdb: Provider = {
  label: "IGDB",
  source: "igdb",
  canSort: () => true,
  async browse({ query, genre, platform, company, sort, page }, limit = PAGE_SIZE) {
    const now = Math.floor(Date.now() / 1000);
    const where = [IGDB_BASE];
    const genreFilter = GENRES.find((g) => g.key === genre)?.igdb;
    if (genreFilter) where.push(genreFilter);
    const system = PLATFORMS.find((p) => p.key === platform);
    if (system) where.push(`platforms = (${system.igdb.join(",")})`);
    if (company) where.push(`involved_companies.company.name = "${igdbText(company)}"`);
    const paging = `limit ${limit}; offset ${(page - 1) * limit};`;
    const done = (games: ExternalGame[]) => ({ games, more: games.length >= limit });
    // A busca do IGDB ordena por relevância e não aceita "sort".
    if (query) return done(await igdbGames(`search "${igdbText(query)}"; where ${where.join(" & ")}; ${paging}`));
    // Num console antigo ou numa empresa só há poucos jogos com muitas notas: os mínimos precisam cair.
    const narrow = !!system || !!company;
    const order = {
      populares: [company ? "" : `total_rating_count > ${system ? 0 : 20}`, "total_rating_count desc"],
      melhores: [`total_rating_count > ${narrow ? 10 : 100}`, "total_rating desc"],
      novos: [`first_release_date <= ${now} & cover != null${narrow ? "" : " & hypes > 0"}`, "first_release_date desc"],
      "em-breve": [`first_release_date > ${now} & cover != null${narrow ? "" : " & hypes > 0"}`, narrow ? "first_release_date asc" : "hypes desc"],
    }[sort];
    if (order[0]) where.push(order[0]);
    return done(await igdbGames(`where ${where.join(" & ")}; sort ${order[1]}; ${paging}`));
  },
  async companies(query) {
    const found = await igdbQuery<{ name: string }>("companies", `fields name; where name ~ *"${igdbText(query)}"* & (developed != null | published != null); limit 12;`);
    return found.map((c) => c.name);
  },
  async fromSteam(appids) {
    const found: ExternalGame[] = [];
    for (const ids of chunks(appids, 200)) {
      const uids = ids.map((id) => `"${id}"`).join(",");
      found.push(...(await igdbGames(`where external_games.external_game_source = ${IGDB_STEAM} & external_games.uid = (${uids}); limit 500;`)));
    }
    // O filtro olha cada lista separadamente: o uid achado pode ser o de outra loja.
    const wanted = new Set(appids);
    return found.filter((g) => g.steamAppId && wanted.has(g.steamAppId));
  },
};

/* ---------- Steam (sem chave) ---------- */

type SteamItem = {
  success: number;
  appid: number;
  name?: string;
  type?: number;
  tagids?: number[];
  basic_info?: { short_description?: string; developers?: { name: string }[]; publishers?: { name: string }[] };
  assets?: { asset_url_format: string; library_capsule_2x?: string; library_capsule?: string; library_hero?: string; header?: string };
  release?: { steam_release_date?: number };
  reviews?: { summary_filtered?: { percent_positive?: number } };
  platforms?: { windows?: boolean; mac?: boolean; steamos_linux?: boolean };
  screenshots?: { all_ages_screenshots?: { filename: string }[] };
};

const STEAM_CDN = "https://shared.akamai.steamstatic.com/store_item_assets/";

/** O endereço da consulta leva todos os ids, então as grandes vão em partes. */
async function steamItems(appids: number[]): Promise<ExternalGame[]> {
  const found: ExternalGame[] = [];
  for (const ids of chunks(appids, 50)) found.push(...(await steamItemsPart(ids)));
  return found;
}

const STEAM_SOFTWARE = 6;

async function steamItemsPart(appids: number[]): Promise<ExternalGame[]> {
  const input = {
    ids: appids.map((appid) => ({ appid })),
    context: { language: "brazilian", country_code: "BR" },
    data_request: {
      include_assets: true,
      include_release: true,
      include_basic_info: true,
      include_reviews: true,
      include_platforms: true,
      include_screenshots: true,
      include_tag_count: 20,
    },
  };
  const { response } = await getJson<{ response: { store_items?: SteamItem[] } }>(
    "Steam",
    `https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=${encodeURIComponent(JSON.stringify(input))}`,
  );
  const items = response.store_items ?? [];
  const byId = new Map(items.map((i) => [i.appid, i]));

  return appids.flatMap((appid) => {
    const g = byId.get(appid);
    if (!g || g.success !== 1 || !g.name || g.type === STEAM_SOFTWARE) return [];
    const asset = (file?: string) =>
      file && g.assets ? STEAM_CDN + g.assets.asset_url_format.replace("${FILENAME}", file) : null;
    const { windows, mac, steamos_linux } = g.platforms ?? {};
    return {
      source: "steam",
      externalId: appid,
      slug: `${slugify(g.name) || "jogo"}-${appid}`,
      name: g.name.replace(/[™®©]/g, "").trim(),
      summary: g.basic_info?.short_description || null,
      releaseDate: day(g.release?.steam_release_date),
      coverUrl: asset(g.assets?.library_capsule_2x ?? g.assets?.library_capsule),
      backdropUrl: asset(g.assets?.library_hero ?? g.assets?.header),
      genres: GENRES.filter((x) => g.tagids?.includes(x.steam)).map((x) => x.label),
      platforms: [windows && "Windows", mac && "macOS", steamos_linux && "Linux"].filter((p) => p !== false && p !== undefined) as string[],
      developers: g.basic_info?.developers?.map((d) => d.name) ?? [],
      publishers: g.basic_info?.publishers?.map((d) => d.name) ?? [],
      screenshots: g.screenshots?.all_ages_screenshots?.slice(0, 8).map((s) => STEAM_CDN + s.filename) ?? [],
      externalScore: g.reviews?.summary_filtered?.percent_positive ?? null,
      steamAppId: appid,
    };
  });
}

const STEAM_OS: Record<string, string> = { windows: "win", macos: "mac", linux: "linux" };

async function steamSearch({ query, genre, platform, sort, page }: BrowseParams, limit: number, extra?: Record<string, string>) {
  // A busca rápida e a completa perguntam a mesma coisa quase ao mesmo tempo.
  "use cache";
  cacheLife("hours");
  const url = new URL("https://store.steampowered.com/search/results/");
  url.search = new URLSearchParams({
    query: "",
    start: String((page - 1) * limit),
    count: String(limit),
    category1: "998", // somente jogos: sem trilhas sonoras, DLC ou ferramentas
    infinite: "1",
    json: "1",
    l: "english",
    ...extra,
  }).toString();
  if (query) url.searchParams.set("term", query);
  else if (extra) url.searchParams.set("sort_by", "Reviews_DESC");
  else if (sort === "populares") url.searchParams.set("filter", "topsellers");
  else if (sort === "melhores") url.searchParams.set("sort_by", "Reviews_DESC");
  else if (sort === "em-breve") url.searchParams.set("filter", "popularcomingsoon");
  else {
    url.searchParams.set("filter", "popularnew");
    url.searchParams.set("sort_by", "Released_DESC");
  }
  const tag = GENRES.find((g) => g.key === genre)?.steam;
  if (tag) url.searchParams.set("tags", String(tag));
  if (platform) url.searchParams.set("os", STEAM_OS[platform]);

  const { results_html, total_count } = await getJson<{ results_html: string; total_count: number }>("Steam", url);
  const ids = [...results_html.matchAll(/data-ds-appid="(\d+)"/g)].map((m) => Number(m[1]));
  // Pacotes com vários jogos ficam de fora, então uma página incompleta não quer dizer que acabou.
  return { ids: [...new Set(ids)].slice(0, limit), more: page * limit < total_count };
}

async function steamIds(params: BrowseParams, limit: number) {
  if (!params.company) return steamSearch(params, limit);
  const [developed, published] = await Promise.all([
    steamSearch(params, limit, { developer: params.company }),
    steamSearch(params, limit, { publisher: params.company }),
  ]);
  return { ids: [...new Set([...developed.ids, ...published.ids])], more: developed.more || published.more };
}

/* ---------- Steam + Wikidata (sem chave) ---------- */

async function known(source: string, ids: number[]): Promise<Map<number, ExternalGame>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select()
    .from(games)
    .where(and(eq(games.source, source), inArray(games.externalId, ids), gt(games.fetchedAt, new Date(Date.now() - STALE_AFTER))));
  return new Map(rows.map((g) => [g.externalId, g]));
}

/** Pega do banco o que ainda está fresco e busca na API só o que falta. Mantém a ordem dos ids. */
async function loadSteam(ids: number[]) {
  const all = await known("steam", ids);
  for (const g of await steamItems(ids.filter((id) => !all.has(id)))) all.set(g.externalId, g);
  return ids.flatMap((id) => all.get(id) ?? []);
}

const sameName = (a: ExternalGame, b: ExternalGame) => normalize(a.name) === normalize(b.name);
/** Um remake de outra época é outro jogo, mesmo com o nome igual. */
function sameTime(a: ExternalGame, b: ExternalGame) {
  if (!a.releaseDate || !b.releaseDate) return true;
  return Math.abs(Number(a.releaseDate.slice(0, 4)) - Number(b.releaseDate.slice(0, 4))) <= 1;
}

/** O que também está na Steam vira o registro da Steam, para não duplicar; o resto ganha a capa. */
async function loadWikidata(found: WikidataGame[]): Promise<ExternalGame[]> {
  const twins = new Map((await loadSteam(found.flatMap((f) => f.steamId ?? [])).catch(() => [])).map((g) => [g.externalId, g]));
  const twinOf = ({ game, steamId }: WikidataGame) => {
    const twin = twins.get(steamId ?? 0);
    // O id sozinho não basta: às vezes ele aponta para uma remasterização bem posterior.
    return twin && (sameName(game, twin) || sameTime(game, twin)) ? twin : undefined;
  };
  const own = found.filter((f) => !twinOf(f));
  const all = await known("wikidata", own.map((f) => f.game.externalId));
  for (const g of await withCovers(own.filter((f) => !all.has(f.game.externalId)))) all.set(g.externalId, g);
  return found.map((f) => {
    const twin = twinOf(f);
    if (!twin) return all.get(f.game.externalId)!;
    const extra = f.game.platforms!.filter((p) => !twin.platforms!.includes(p));
    // Sem `id`, o registro é gravado de novo, agora com os consoles.
    return extra.length ? { ...twin, id: undefined, platforms: [...twin.platforms!, ...extra] } : twin;
  });
}

const openCatalog: Provider = {
  label: "Steam, Wikidata e Wikipédia",
  source: "steam",
  canSort: ({ platform }) => !platform || platform in STEAM_OS,
  async browse(params, limit = PAGE_SIZE) {
    const { query, company, platform } = params;
    const onSteam = !platform || platform in STEAM_OS;
    const onWikidata = !onSteam || (!platform && !!(query || company));
    const size = onSteam && onWikidata && limit === PAGE_SIZE ? PAGE_SIZE / 2 : limit;
    const sources = [
      onSteam && steamIds(params, size).then(async ({ ids, more }) => ({ games: await loadSteam(ids), more })),
      // O Wikidata não diz o total, e os itens sem nome ou sem dados caem fora da página.
      onWikidata && searchWikidata(params, size).then(async (found) => ({ games: await loadWikidata(found), more: found.length > size / 2 })),
    ].filter((s) => s !== false);
    const settled = await Promise.allSettled(sources);
    const ok = settled.flatMap((s) => (s.status === "fulfilled" ? s.value : []));
    const failed = settled.flatMap((s) => (s.status === "rejected" ? s.reason : []));
    if (!ok.length) throw failed[0];
    for (const e of failed) console.error("[catálogo]", e instanceof Error ? e.message : e);

    // Intercala as fontes e tira os repetidos.
    const merged: ExternalGame[] = [];
    for (let i = 0; i < Math.max(...ok.map((r) => r.games.length)); i++) {
      for (const { games } of ok) {
        const game = games[i];
        if (!game) continue;
        const twin = merged.findIndex((m) => (m.source === game.source ? m.externalId === game.externalId : sameName(m, game) && sameTime(m, game)));
        if (twin < 0) merged.push(game);
        // O registro da Steam ganha: é o que as listas sem filtro mostram.
        else if (game.source === "steam" && (merged[twin].source !== "steam" || game.platforms!.length > merged[twin].platforms!.length)) merged[twin] = game;
      }
    }
    if (query) merged.sort((a, b) => distance(a.name, query) - distance(b.name, query));
    return { games: merged, more: ok.some((r) => r.more), partial: failed.length > 0 || merged.some((g) => g.fetchedAt?.getTime() === 0) };
  },
  companies: wikidataCompanies,
  fromSteam: loadSteam,
  quick: async (query, limit) => loadSteam((await steamSearch({ query, sort: "populares", page: 1 }, limit)).ids),
};

export const provider: Provider = process.env.IGDB_CLIENT_ID && process.env.IGDB_CLIENT_SECRET ? igdb : openCatalog;

/** Versão atual de um jogo na API de onde ele veio. */
export async function fetchGame(source: string, id: number): Promise<ExternalGame | null> {
  if (source === "igdb") return (await igdbGames(`where id = ${id};`))[0] ?? null;
  if (source === "wikidata") return getWikidataGame(id);
  return (await steamItems([id]))[0] ?? null;
}
