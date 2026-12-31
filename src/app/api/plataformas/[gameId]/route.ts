import { toId } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getPlatforms } from "@/server/games";

/** Plataformas em que o jogo saiu, conferidas também fora da Steam. */
export async function GET(_: Request, { params }: { params: Promise<{ gameId: string }> }) {
  if (!(await getViewer())) return Response.json(null, { status: 401 });
  const id = toId((await params).gameId);
  const platforms = id && (await getPlatforms(id));
  return platforms ? Response.json({ platforms }) : Response.json(null, { status: 404 });
}
