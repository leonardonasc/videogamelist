import { browseGames } from "@/server/games";

/** Busca rápida do cabeçalho e dos seletores de jogos. */
export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  if (query.length < 2) return Response.json({ games: [], error: false });
  return Response.json(await browseGames({ query, sort: "populares", page: 1 }, 8));
}
