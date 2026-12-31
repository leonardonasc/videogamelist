import type { Metadata } from "next";
import { Poster } from "@/components/poster";
import { Empty, Pager, PageTitle, toPage } from "@/components/ui";
import { companyHref } from "@/lib/shared";
import { browseGames, getKnownCompanyGames } from "@/server/games";

/** O nome chega codificado na URL; um `%` solto não pode derrubar a página. */
function companyName(raw: string) {
  try {
    return decodeURIComponent(raw).trim().slice(0, 120);
  } catch {
    return raw.slice(0, 120);
  }
}

export async function generateMetadata({ params }: PageProps<"/empresa/[nome]">): Promise<Metadata> {
  const name = companyName((await params).nome);
  return { title: `Jogos da ${name}` };
}

export default async function CompanyPage({ params, searchParams }: PageProps<"/empresa/[nome]">) {
  const [{ nome }, query] = await Promise.all([params, searchParams]);
  const name = companyName(nome);
  const page = toPage(query.pagina);
  const [catalog, known] = await Promise.all([
    browseGames({ company: name, sort: "populares", page }),
    page === 1 ? getKnownCompanyGames(name) : [],
  ]);
  const seen = new Set(catalog.games.map((g) => g.id));
  const games = [...catalog.games, ...known.filter((g) => !seen.has(g.id))];
  return (
    <div className="wrap">
      <PageTitle>{name}</PageTitle>
      <p className="mt-1 mb-6 text-[15px]">Jogos que a empresa desenvolveu ou publicou.</p>
      {games.length ? (
        <div className="poster-grid">{games.map((g, i) => <Poster key={g.id} game={g} eager={i < 14} />)}</div>
      ) : (
        <Empty>
          {catalog.error
            ? "O catálogo de jogos não respondeu. Recarregue a página em instantes."
            : page > 1
              ? "Não há mais jogos por aqui."
              : "Nenhum jogo encontrado para esta empresa."}
        </Empty>
      )}
      <Pager page={page} hasNext={catalog.more} href={(p) => `${companyHref(name)}${p > 1 ? `?pagina=${p}` : ""}`} />
    </div>
  );
}
