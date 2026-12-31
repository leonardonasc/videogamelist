import { getViewer } from "@/server/auth";
import { getBannerGames } from "@/server/queries";

/** Jogos da conta com imagens para o banner do perfil. */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json(null, { status: 401 });
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  return Response.json({ games: await getBannerGames(viewer.id, query) }, { headers: { "Cache-Control": "private, no-store" } });
}
