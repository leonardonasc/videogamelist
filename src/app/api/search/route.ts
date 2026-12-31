import { findMembers } from "@/server/queries";
import { browseGames, quickGames, searchCompanies, searchKnownGames } from "@/server/games";

/**
 * Busca do cabeçalho e dos seletores. O navegador pede as partes ao mesmo tempo e mostra o que chegar:
 * `em=conhecidos` (só o banco, imediato), `em=rapido`, `em=empresas`, `em=pessoas` e, sem `em`, o catálogo completo.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const part = params.get("em");
  if (part === "empresas") return Response.json({ companies: query.length < 2 ? [] : await searchCompanies(query, 5) });
  if (part === "pessoas") {
    const people = query.length < 2 ? [] : await findMembers(query, 4);
    return Response.json({ people: people.map(({ id, name, username, image }) => ({ id, name, username, image })) });
  }
  if (query.length < 2) return Response.json({ games: [], error: false });
  if (part === "conhecidos") return Response.json({ games: await searchKnownGames(query), error: false });
  if (part === "rapido") return Response.json({ games: await quickGames(query, 10), error: false });
  const { games, error } = await browseGames({ query, sort: "populares", page: 1 }, 10);
  return Response.json({ games: games.slice(0, 12), error });
}
