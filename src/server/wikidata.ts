import "server-only";
import { GENRES, normalize, PLATFORMS } from "@/lib/shared";
import { type BrowseParams, type ExternalGame, getJson, slugify, TIMEOUT, USER_AGENT } from "./external";

// Catálogo aberto e sem chave: o Wikidata diz o que existe, em qual console e de quem;
// a Wikipédia dá a capa e o resumo. Cobre os consoles antigos, que a Steam não tem.

const EN = "https://en.wikipedia.org/";
const PT = "https://pt.wikipedia.org/";
// Jogo, remake, remaster e coletânea.
const IS_GAME = "haswbstatement:P31=Q7889|P31=Q4393107|P31=Q65963104|P31=Q16070115";
// Desenvolvedora, publicadora ou qualquer empresa da indústria de jogos.
const IS_COMPANY = "haswbstatement:P31=Q210167|P31=Q1137109|P452=Q941594";

/* ---------- consultas ---------- */

type Row = Partial<Record<"g" | "n" | "k" | "v" | "l", { value: string; "xml:lang"?: string }>>;

async function sparql(query: string): Promise<Row[]> {
  const { results } = await getJson<{ results: { bindings: Row[] } }>("Wikidata", "https://query.wikidata.org/sparql", {
    method: "POST",
    headers: { "User-Agent": USER_AGENT, Accept: "application/sparql-results+json" },
    body: new URLSearchParams({ query }),
  });
  return results.bindings;
}

const lastPart = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);
const itemId = (uri: string) => Number(lastPart(uri).slice(1));
const quoted = (s: string) => `"${s.replace(/[\\"\n\r]/g, " ")}"`;
// Sem o otimizador, que escolhe planos que estouram o tempo: a ordem escrita já é a certa.
const IN_ORDER = `hint:Query hint:optimizer "None".`;
const labelOf = (item: string) =>
  `OPTIONAL { ${item} rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ${item} rdfs:label ?mul FILTER(LANG(?mul) = "mul") } BIND(COALESCE(?en, ?mul) AS ?l)`;

/** Busca do próprio Wikidata dentro da consulta: preenche ?g, com ?n na ordem do mais citado para o menos. */
const searching = (search: string, limit: number, offset = 0) => `SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search"; wikibase:limit ${limit} .
    bd:serviceParam mwapi:srsearch ${quoted(search)}; mwapi:srsort "incoming_links_desc"; mwapi:srlimit "${limit}"; mwapi:sroffset "${offset}".
    ?t wikibase:apiOutput mwapi:title. ?n wikibase:apiOrdinal true.
  } BIND(IRI(CONCAT(STR(wd:), ?t)) AS ?g)`;

/** Termos soltos, sem os operadores da busca. O último casa por prefixo, para funcionar enquanto se digita. */
function terms(query: string) {
  const words = query.replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const last = words.pop();
  if (!last) return "";
  if (/^\d+$/.test(last)) return [...words, last].join(" ");
  // Uma ou duas letras no fim ainda não ajudam; quem ordena por semelhança cuida delas.
  return last.length < 3 && words.length ? `${words.join(" ")}*` : [...words, `${last}*`].join(" ");
}

/* ---------- API da Wikipédia ---------- */

let pausedUntil = 0;

/** Sem identificação o limite é de ~10 chamadas por minuto; ao atingi-lo, espera o prazo que ela pede. */
async function wikipedia<T>(site: string, params: Record<string, string>): Promise<T> {
  if (Date.now() < pausedUntil) throw new Error("Wikipédia: aguardando o limite de chamadas liberar");
  const res = await fetch(`${site}w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params })}`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (res.status === 429) pausedUntil = Date.now() + (Number(res.headers.get("retry-after")) || 60) * 1000;
  if (!res.ok) throw new Error(`Wikipédia respondeu HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/** Imagem principal de cada artigo, que nos de jogos é a capa. */
async function covers(titles: string[]): Promise<Map<string, string>> {
  type Page = { title: string; thumbnail?: { source: string } };
  const chunks = Array.from({ length: Math.ceil(titles.length / 50) }, (_, i) => titles.slice(i * 50, i * 50 + 50));
  const answers = await Promise.all(
    chunks.map((chunk) =>
      wikipedia<{ query?: { pages: Page[] } }>(EN, {
        prop: "pageimages",
        piprop: "thumbnail",
        pithumbsize: "500",
        pilimit: "50",
        pilicense: "any",
        titles: chunk.join("|"),
      }),
    ),
  );
  return new Map(answers.flatMap((a) => a.query?.pages ?? []).flatMap((p) => (p.thumbnail ? [[p.title, p.thumbnail.source.split("?")[0]]] : [])));
}

/** Primeiro parágrafo, sem passar muito do tamanho das descrições da Steam. */
function shorten(text: string) {
  const [paragraph] = text.trim().split("\n");
  if (paragraph.length <= 600) return paragraph;
  const end = paragraph.lastIndexOf(". ", 600);
  return end > 200 ? paragraph.slice(0, end + 1) : `${paragraph.slice(0, 600).trimEnd()}…`;
}

/** Resumo do artigo em português ou, na falta, em inglês. */
export async function wikidataSummary(id: number): Promise<string | null> {
  const rows = await sparql(`SELECT ?k ?l WHERE { VALUES ?k { <${PT}> <${EN}> } ?v schema:about wd:Q${id}; schema:isPartOf ?k; schema:name ?l }`);
  for (const site of [PT, EN]) {
    const title = rows.find((r) => r.k?.value === site)?.l?.value;
    if (!title) continue;
    const data = await wikipedia<{ query?: { pages: { extract?: string }[] } }>(site, { prop: "extracts", exintro: "1", explaintext: "1", titles: title });
    const text = shorten(data.query?.pages[0]?.extract ?? "");
    if (text) return text;
  }
  return null;
}

/* ---------- jogos ---------- */

/** Jogo ainda sem capa: ela exige outra chamada, que só vale fazer para o que não está no banco. */
export type WikidataGame = { game: ExternalGame; steamId: number | null; article: string | null };

/** `items` precisa preencher ?g e ?n. */
async function readGames(items: string): Promise<WikidataGame[]> {
  // Uma linha por fato: cruzar plataformas, gêneros e empresas na mesma linha multiplicaria o resultado.
  const rows = await sparql(`SELECT ?g ?n ?k ?v ?l WITH { SELECT ?g ?n WHERE { ${IN_ORDER} ${items} } } AS %items WHERE { ${IN_ORDER}
    { INCLUDE %items VALUES ?k { wdt:P400 wdt:P136 wdt:P577 wdt:P1733 } ?g ?k ?v }
    UNION { INCLUDE %items VALUES ?k { wdt:P178 wdt:P123 } ?g ?k ?v ${labelOf("?v")} }
    UNION { INCLUDE %items ?g rdfs:label ?v FILTER(LANG(?v) IN ("en", "mul")) BIND("label" AS ?k) }
    UNION { INCLUDE %items BIND("article" AS ?k) ?v schema:about ?g; schema:isPartOf <${EN}>; schema:name ?l } }`);
  const grouped = [...Map.groupBy(rows, (r) => itemId(r.g!.value))].sort(([, a], [, b]) => Number(a[0].n!.value) - Number(b[0].n!.value));
  return grouped.flatMap(([id, facts]) => {
    const get = (key: string) => facts.filter((r) => lastPart(r.k!.value) === key);
    const labels = get("label");
    const name = (labels.find((r) => r.v!["xml:lang"] === "en") ?? labels[0])?.v!.value;
    if (!name) return [];
    const ids = (property: string) => new Set(get(property).map((r) => itemId(r.v!.value)));
    const companies = (property: string) => [...new Set(get(property).flatMap((r) => r.l?.value ?? []))];
    const genres = ids("P136");
    const platforms = ids("P400");
    const dates = get("P577").map((r) => r.v!.value.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    return {
      steamId: Number(get("P1733")[0]?.v!.value) || null,
      article: get("article")[0]?.l?.value ?? null,
      game: {
        source: "wikidata",
        externalId: id,
        slug: `${slugify(name) || "jogo"}-q${id}`,
        name,
        summary: null,
        releaseDate: dates.sort()[0] ?? null,
        coverUrl: null,
        backdropUrl: null,
        genres: GENRES.filter((g) => g.wikidata.some((q) => genres.has(q))).map((g) => g.label),
        platforms: PLATFORMS.filter((p) => p.wikidata.some((q) => platforms.has(q))).map((p) => p.label),
        developers: companies("P178"),
        publishers: companies("P123"),
        screenshots: [],
        externalScore: null,
      },
    };
  });
}

type SteamGame = { id: number; appid: number; name: string; releaseDate: string | null };

/** Plataformas de jogos da Steam, por id local. Procura pelo id da Steam e, na falta, pelo nome exato. */
export async function wikidataPlatforms(wanted: SteamGame[]): Promise<Map<number, string[]>> {
  const FACTS = `VALUES ?k { wdt:P400 wdt:P577 rdfs:label } ?g ?k ?v FILTER(!ISLITERAL(?v) || LANG(?v) IN ("", "en", "mul"))`;
  type Item = { platforms: string[]; names: string[]; years: number[] };
  const read = async (items: string) => {
    const byGame = new Map<number, Item[]>();
    for (const [n, rows] of Map.groupBy(await sparql(`SELECT ?n ?g ?k ?v WHERE { ${IN_ORDER} ${items} ${FACTS} }`), (r) => Number(r.n!.value))) {
      const items = [...Map.groupBy(rows, (r) => r.g!.value).values()].map((facts) => {
        const get = (key: string) => facts.filter((r) => lastPart(r.k!.value).endsWith(key)).map((r) => r.v!.value);
        const ids = new Set(get("P400").map(itemId));
        return {
          platforms: PLATFORMS.filter((p) => p.wikidata.some((q) => ids.has(q))).map((p) => p.label),
          names: get("label").map(normalize),
          years: get("P577").map((d) => Number(d.slice(0, 4))),
        };
      });
      byGame.set(n, items);
    }
    return byGame;
  };
  const sameTime = (g: SteamGame, item: Item) => !g.releaseDate || item.years.some((y) => Math.abs(y - Number(g.releaseDate!.slice(0, 4))) <= 1);
  const found = new Map<number, string[]>();
  const keep = (g: SteamGame, items: Item[]) => {
    const platforms = [...new Set(items.flatMap((i) => i.platforms))];
    if (platforms.length) found.set(g.id, platforms);
  };

  const byId = await read(`VALUES (?n ?s) { ${wanted.map((g) => `(${g.id} "${g.appid}")`).join(" ")} } ?g wdt:P1733 ?s.`);
  // O id sozinho não basta: às vezes ele aponta para uma remasterização bem posterior.
  for (const g of wanted) keep(g, (byId.get(g.id) ?? []).filter((i) => i.names.includes(normalize(g.name)) || sameTime(g, i)));

  const rest = wanted.filter((g) => !found.has(g.id));
  if (rest.length) {
    const names = rest.flatMap((g) => ["en", "mul"].map((lang) => `(${g.id} ${quoted(g.name)}@${lang})`)).join(" ");
    const byName = await read(
      `VALUES (?n ?name) { ${names} } ?g rdfs:label ?name. VALUES ?type { wd:Q7889 wd:Q4393107 wd:Q65963104 wd:Q16070115 } ?g wdt:P31 ?type.`,
    );
    for (const g of rest) {
      const items = byName.get(g.id) ?? [];
      // Com mais de um jogo do mesmo nome, só vale o da mesma época.
      keep(g, items.length > 1 ? items.filter((i) => g.releaseDate && sameTime(g, i)) : items);
    }
  }
  return found;
}

export async function searchWikidata({ query, genre, platform, company, page }: BrowseParams, limit: number): Promise<WikidataGame[]> {
  const filters = [IS_GAME];
  if (query) {
    const words = terms(query);
    if (!words) return [];
    filters.unshift(words);
  }
  const oneOf = (property: string, ids: readonly number[]) => ids.map((id) => `${property}=Q${id}`).join("|");
  const system = PLATFORMS.find((p) => p.key === platform);
  if (system) filters.push(`haswbstatement:${oneOf("P400", system.wikidata)}`);
  const kind = GENRES.find((g) => g.key === genre);
  if (kind) filters.push(`haswbstatement:${oneOf("P136", kind.wikidata)}`);
  if (company) {
    const ids = await companyIds(company);
    if (!ids.length) return [];
    filters.push(`haswbstatement:${oneOf("P178", ids)}|${oneOf("P123", ids)}`);
  }
  return readGames(searching(filters.join(" "), limit, (page - 1) * limit));
}

export async function getWikidataGame(id: number): Promise<ExternalGame | null> {
  const [found] = await readGames(`VALUES (?g ?n) { (wd:Q${id} 0) }`);
  return found ? (await withCovers([found]))[0] : null;
}

/** Completa com as capas. Se a Wikipédia não responder, o jogo sai marcado como vencido, para tentar de novo depois. */
export async function withCovers(found: WikidataGame[]): Promise<ExternalGame[]> {
  const titles = found.flatMap((f) => f.article ?? []);
  if (!titles.length) return found.map((f) => f.game);
  try {
    const images = await covers(titles);
    return found.map(({ game, article }) => ({ ...game, coverUrl: images.get(article ?? "") ?? null }));
  } catch (e) {
    console.error("[capas]", e instanceof Error ? e.message : e);
    return found.map(({ game }) => ({ ...game, fetchedAt: new Date(0) }));
  }
}

/* ---------- empresas ---------- */

const companyKey = (name: string) => normalize(name).replace(/( (co|ltd|inc|llc|corp|corporation|limited))+$/, "");

/** Itens com exatamente este nome. Os que não forem empresas não têm jogos ligados a eles. */
async function companyIds(name: string): Promise<number[]> {
  const rows = await sparql(`SELECT ?g ?l WHERE { ${IN_ORDER} SERVICE wikibase:mwapi {
      bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; wikibase:limit 20 .
      bd:serviceParam mwapi:search ${quoted(name)}; mwapi:language "en".
      ?g wikibase:apiOutputItem mwapi:item.
    } ${labelOf("?g")} }`);
  const wanted = companyKey(name);
  return [...new Set(rows.filter((r) => r.l && companyKey(r.l.value) === wanted).map((r) => itemId(r.g!.value)))];
}

export async function wikidataCompanies(query: string): Promise<string[]> {
  const words = terms(query);
  if (!words) return [];
  const rows = await sparql(`SELECT ?n ?l WHERE { ${IN_ORDER} ${searching(`${words} ${IS_COMPANY}`, 12)} ${labelOf("?g")} }`);
  return rows.sort((a, b) => Number(a.n!.value) - Number(b.n!.value)).flatMap((r) => r.l?.value ?? []);
}
