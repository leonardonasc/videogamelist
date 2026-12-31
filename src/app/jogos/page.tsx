import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GameSearch } from "@/components/game-search";
import { PlatformFilter } from "@/components/platform";
import { Poster } from "@/components/poster";
import { SteamScore } from "@/components/steam-score";
import { Empty, first, Pager, PageTitle, Pills, Section, toPage } from "@/components/ui";
import { companyHref, GENRES, PLATFORMS, SORTS } from "@/lib/shared";
import { browseGames, searchCompanies } from "@/server/games";
import { provider } from "@/server/providers";
import { getTrending } from "@/server/queries";

export const metadata: Metadata = { title: "Jogos" };

async function Companies({ query }: { query: string }) {
  const names = await searchCompanies(query);
  if (!names.length) return null;
  return (
    <Section title="Empresas">
      <ul className="flex flex-wrap gap-2">
        {names.map((name) => <li key={name}><Link href={companyHref(name)} className="btn">{name}</Link></li>)}
      </ul>
    </Section>
  );
}

export default async function GamesPage({ searchParams }: PageProps<"/jogos">) {
  const params = await searchParams;
  const query = (first(params.q) ?? "").trim().slice(0, 80);
  const genre = GENRES.find((g) => g.key === first(params.genero))?.key;
  const platform = PLATFORMS.find((p) => p.key === first(params.plataforma));
  const canSort = !query && provider.canSort({ platform: platform?.key });
  const sort = (canSort && SORTS.find((s) => s.key === first(params.ordem))?.key) || "populares";
  const page = toPage(params.pagina);

  const href = (change: Record<string, string | undefined>) => {
    const next = { q: query || undefined, genero: genre, plataforma: platform?.key, ordem: sort === "populares" ? undefined : sort, ...change };
    const qs = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1])).toString();
    return qs ? `/jogos?${qs}` : "/jogos";
  };

  const plain = !query && !genre && !platform && sort === "populares" && page === 1;
  const [{ games, scores, more, error }, trending] = await Promise.all([
    browseGames({ query: query.toLowerCase() || undefined, genre, platform: platform?.key, sort, page }),
    plain ? getTrending(6) : [],
  ]);

  return (
    <div className="wrap">
      <PageTitle>{query ? `Resultados para “${query}”` : platform ? `Jogos de ${platform.label}` : "Jogos"}</PageTitle>
      <form action="/jogos" role="search" key={`${query}|${platform?.key}`} className="mt-5 flex gap-2">
        <GameSearch defaultValue={query} />
        <PlatformFilter value={platform?.key} />
        {genre && <input type="hidden" name="genero" value={genre} />}
        <button type="submit" className="btn h-auto">Buscar</button>
      </form>
      <div className="mt-4 space-y-2">
        {canSort && <Pills items={SORTS.map((s) => ({ href: href({ ordem: s.key === "populares" ? undefined : s.key }), label: s.label, active: s.key === sort }))} />}
        <Pills
          items={[
            { href: href({ genero: undefined }), label: "Todos os gêneros", active: !genre },
            ...GENRES.map((g) => ({ href: href({ genero: g.key }), label: g.label, active: g.key === genre })),
          ]}
        />
      </div>

      {query && page === 1 && <Suspense key={query} fallback={null}><Companies query={query.toLowerCase()} /></Suspense>}
      {trending.length > 0 && (
        <Section title="Em alta entre os membros">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">{trending.map((g) => <Poster key={g.id} game={g} eager />)}</div>
        </Section>
      )}
      <Section title={query ? "Jogos encontrados" : SORTS.find((s) => s.key === sort)!.label}>
        {games.length ? (
          <div className="poster-grid">{games.map((g, i) => <div key={g.id}><Poster game={g} eager={i < 14} /><SteamScore score={scores[g.id]} /></div>)}</div>
        ) : (
          <Empty>
            {error
              ? "O catálogo de jogos não respondeu. Recarregue a página em instantes."
              : page > 1
                ? "Não há mais jogos por aqui."
                : "Nenhum jogo encontrado. Tente outro nome ou tire os filtros."}
          </Empty>
        )}
        <Pager page={page} hasNext={more} href={(p) => href({ pagina: p > 1 ? String(p) : undefined })} />
      </Section>
    </div>
  );
}
