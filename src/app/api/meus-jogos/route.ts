import { getManagedGames } from "@/server/achievements";
import { getViewer } from "@/server/auth";

/** Jogos da conta para remover; com `?escondidos`, os que podem voltar. */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json(null, { status: 401 });
  const hidden = new URL(request.url).searchParams.has("escondidos");
  return Response.json({ games: await getManagedGames(viewer.id, hidden) }, { headers: { "Cache-Control": "private, no-store" } });
}
