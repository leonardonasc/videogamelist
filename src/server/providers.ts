import "server-only";
import type { games } from "@/db/schema";
import { GENRES, type SortKey } from "@/lib/shared";

/** Um jogo como veio da API, pronto para gravar em `games`. */
export type ExternalGame = Omit<typeof games.$inferInsert, "id" | "fetchedAt">;

export type BrowseParams = { query?: string; genre?: string; sort: SortKey; page: number };
export const PAGE_SIZE = 42;

interface Provider {
  source: "igdb" | "steam";
  label: string;
  browse(params: BrowseParams, limit?: number): Promise<ExternalGame[]>;
  get(externalId: number): Promise<ExternalGame | null>;
}

const TIMEOUT = 10_000;
const day = (unix?: number) => (unix ? new Date(unix * 1000).toISOString().slice(0, 10) : null);
const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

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
  platforms?: { name: string; abbreviation?: string }[];
  involved_companies?: { developer: boolean; publisher: boolean; company?: { name: string } }[];
};

const IGDB_FIELDS =
  "fields name,slug,summary,first_release_date,total_rating,cover.image_id,artworks.image_id,screenshots.image_id," +
  "genres.name,platforms.name,platforms.abbreviation,involved_companies.developer,involved_companies.publisher," +
  "involved_companies.company.name;";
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

async function igdbGames(body: string): Promise<ExternalGame[]> {
  const res = await fetch("https://api.igdb.com/v4/games", {
    method: "POST",
    headers: { "Client-ID": process.env.IGDB_CLIENT_ID!, Authorization: `Bearer ${await getIgdbToken()}` },
    body: `${IGDB_FIELDS} ${body}`,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (res.status === 401) igdbToken = null;
  if (!res.ok) throw new Error(`IGDB respondeu HTTP ${res.status}`);
  return ((await res.json()) as IgdbGame[]).map((g) => {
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
      platforms: g.platforms?.map((x) => x.abbreviation ?? x.name) ?? [],
      developers: companies("developer"),
      publishers: companies("publisher"),
      screenshots: g.screenshots?.slice(0, 8).map((s) => igdbImage(s.image_id, "720p")) ?? [],
      externalScore: g.total_rating ? Math.round(g.total_rating) : null,
    };
  });
}

const igdb: Provider = {
  source: "igdb",
  label: "IGDB",
  browse({ query, genre, sort, page }, limit = PAGE_SIZE) {
    const now = Math.floor(Date.now() / 1000);
    const where = [IGDB_BASE];
    const genreFilter = GENRES.find((g) => g.key === genre)?.igdb;
    if (genreFilter) where.push(genreFilter);
    const paging = `limit ${limit}; offset ${(page - 1) * limit};`;
    if (query) {
      // A busca do IGDB ordena por relevância e não aceita "sort".
      const term = query.replace(/["\\;]/g, " ");
      return igdbGames(`search "${term}"; where ${where.join(" & ")}; ${paging}`);
    }
    const order = {
      populares: ["total_rating_count > 20", "total_rating_count desc"],
      melhores: ["total_rating_count > 100", "total_rating desc"],
      novos: [`first_release_date <= ${now} & cover != null & hypes > 0`, "first_release_date desc"],
      "em-breve": [`first_release_date > ${now} & cover != null & hypes > 0`, "hypes desc"],
    }[sort];
    where.push(order[0]);
    return igdbGames(`where ${where.join(" & ")}; sort ${order[1]}; ${paging}`);
  },
  async get(id) {
    return (await igdbGames(`where id = ${id};`))[0] ?? null;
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

async function steamItems(appids: number[]): Promise<ExternalGame[]> {
  if (!appids.length) return [];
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
  const res = await fetch(
    `https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=${encodeURIComponent(JSON.stringify(input))}`,
    { signal: AbortSignal.timeout(TIMEOUT) },
  );
  if (!res.ok) throw new Error(`Steam respondeu HTTP ${res.status}`);
  const items = ((await res.json()) as { response: { store_items?: SteamItem[] } }).response.store_items ?? [];
  const byId = new Map(items.map((i) => [i.appid, i]));

  return appids.flatMap((appid) => {
    const g = byId.get(appid);
    if (!g || g.success !== 1 || !g.name) return [];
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
    };
  });
}

const steam: Provider = {
  source: "steam",
  label: "Steam",
  async browse({ query, genre, sort, page }, limit = PAGE_SIZE) {
    const url = new URL("https://store.steampowered.com/search/results/");
    url.search = new URLSearchParams({
      query: "",
      start: String((page - 1) * limit),
      count: String(limit),
      category1: "998", // somente jogos: sem trilhas sonoras, DLC ou ferramentas
      infinite: "1",
      json: "1",
      l: "english",
    }).toString();
    if (query) url.searchParams.set("term", query);
    else if (sort === "populares") url.searchParams.set("filter", "topsellers");
    else if (sort === "melhores") url.searchParams.set("sort_by", "Reviews_DESC");
    else if (sort === "em-breve") url.searchParams.set("filter", "popularcomingsoon");
    else {
      url.searchParams.set("filter", "popularnew");
      url.searchParams.set("sort_by", "Released_DESC");
    }
    const tag = GENRES.find((g) => g.key === genre)?.steam;
    if (tag) url.searchParams.set("tags", String(tag));

    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) throw new Error(`Steam respondeu HTTP ${res.status}`);
    const { results_html } = (await res.json()) as { results_html: string };
    const ids = [...results_html.matchAll(/data-ds-appid="(\d+)"/g)].map((m) => Number(m[1]));
    return steamItems([...new Set(ids)].slice(0, limit));
  },
  async get(id) {
    return (await steamItems([id]))[0] ?? null;
  },
};

export const provider: Provider = process.env.IGDB_CLIENT_ID && process.env.IGDB_CLIENT_SECRET ? igdb : steam;
export const providerFor = (source: string): Provider => (source === "igdb" ? igdb : steam);
