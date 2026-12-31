import { getViewer } from "@/server/auth";
import { countPending, steamEnabled, SteamError, syncAchievements, syncLibrary } from "@/server/steam";

export const maxDuration = 60;

/**
 * Uma etapa da sincronização: com `?inicio` lê os jogos e as horas; sem, as conquistas de mais alguns jogos.
 * O navegador chama até `pending` zerar, então nenhuma chamada fica longa demais. É uma rota, e não uma
 * server action, porque ações entram em fila e travariam os outros botões enquanto isso.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Entre na sua conta para fazer isso." }, { status: 401 });
  if (!steamEnabled) return Response.json({ error: "A Steam não está configurada neste site." }, { status: 503 });
  try {
    if (new URL(request.url).searchParams.has("inicio")) await syncLibrary(viewer.id);
    else await syncAchievements(viewer.id);
    return Response.json({ pending: await countPending(viewer.id) });
  } catch (e) {
    if (e instanceof SteamError) return Response.json({ error: e.message }, { status: 422 });
    console.error("[steam]", e instanceof Error ? e.message : e);
    return Response.json({ error: "A Steam não respondeu. Tente de novo em instantes." }, { status: 502 });
  }
}
