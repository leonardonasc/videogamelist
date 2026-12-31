import type { Metadata } from "next";
import { Poster } from "@/components/poster";
import { Empty, first, Pager, PageTitle, Pills, Section, toPage } from "@/components/ui";
import { GENRES, SORTS } from "@/lib/shared";
import { browseGames } from "@/server/games";
import { PAGE_SIZE } from "@/server/providers";
import { getTrending } from "@/server/queries";

export const metadata: Metadata = { title: "Jogos" };

export default async function GamesPage({ searchParams }: PageProps<"/jogos">) {
  const params = await searchParams;
  const query = (first(params.q) ?? "").trim().slice(0, 80);
  const genre = GENRES.find((g) => g.key === first(params.genero))?.key;
  const sort = SORTS.find((s) => s.key === first(params.ordem))?.key ?? "populares";
  const page = toPage(params.pagina);

  const href = (change: Record<string, string | undefined>) => {
    const next = { q: query || undefined, genero: genre, ordem: sort === "populares" ? undefined : sort, ...change };
    const qs = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1])).toString();
    return qs ? `/jogos?${qs}` : "/jogos";
  };

  const plain = !query && !genre && sort === "populares" && page === 1;
  const [{ games, error }, trending] = await Promise.all([
    browseGames({ query: query.toLowerCase() || undefined, genre, sort, page }),
    plain ? getTrending(6) : [],
  ]);

  return (
    <div className="wrap">
      <PageTitle>{query ? `Resultados para “${query}”` : "Jogos"}</PageTitle>
      <form action="/jogos" role="search" className="mt-5 flex gap-2">
        <input type="search" name="q" aria-label="Buscar jogos" placeholder="Nome do jogo" defaultValue={query} key={query} maxLength={80} className="field" />
        <button type="submit" className="btn h-auto">Buscar</button>
      </form>
      <div className="mt-4 space-y-2">
        {!query && <Pills items={SORTS.map((s) => ({ href: href({ ordem: s.key === "populares" ? undefined : s.key }), label: s.label, active: s.key === sort }))} />}
        <Pills
          items={[
            { href: href({ genero: undefined }), label: "Todos os gêneros", active: !genre },
            ...GENRES.map((g) => ({ href: href({ genero: g.key }), label: g.label, active: g.key === genre })),
          ]}
        />
      </div>

      {trending.length > 0 && (
        <Section title="Em alta entre os membros">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">{trending.map((g) => <Poster key={g.id} game={g} eager />)}</div>
        </Section>
      )}
      <Section title={query ? "Jogos encontrados" : SORTS.find((s) => s.key === sort)!.label}>
        {games.length ? (
          <div className="poster-grid">{games.map((g) => <Poster key={g.id} game={g} />)}</div>
        ) : (
          <Empty>
            {error
              ? "O catálogo de jogos não respondeu. Recarregue a página em instantes."
              : page > 1
                ? "Não há mais jogos por aqui."
                : "Nenhum jogo encontrado. Tente outro nome ou tire o filtro de gênero."}
          </Empty>
        )}
        <Pager page={page} hasNext={games.length >= PAGE_SIZE - 6} href={(p) => href({ pagina: p > 1 ? String(p) : undefined })} />
      </Section>
    </div>
  );
}
