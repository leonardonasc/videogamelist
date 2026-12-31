import { getViewer } from "@/server/auth";
import { getEntry } from "@/server/queries";

/** Detalhes completos de um jogo na conta de quem está logado. */
export async function GET(_: Request, { params }: { params: Promise<{ gameId: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json(null, { status: 401 });
  const gameId = Number((await params).gameId);
  if (!Number.isInteger(gameId) || gameId < 1 || gameId > 2_147_483_647) return Response.json(null, { status: 400 });
  return Response.json(await getEntry(viewer.id, gameId), { headers: { "Cache-Control": "private, no-store" } });
}
