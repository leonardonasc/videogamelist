import { type NextRequest, NextResponse } from "next/server";
import { getViewer } from "@/server/auth";
import { linkSteam, steamEnabled, verifySteamLogin } from "@/server/steam";
import { siteOrigin, STATE_COOKIE, steamReturnUrl } from "@/server/steam-return";

async function connect(request: NextRequest): Promise<"conectada" | "ocupada" | "falhou"> {
  const viewer = await getViewer();
  const state = request.cookies.get(STATE_COOKIE)?.value;
  const params = request.nextUrl.searchParams;
  if (!viewer || !steamEnabled || !state || params.get("estado") !== state) return "falhou";
  try {
    const steamId = await verifySteamLogin(params, steamReturnUrl(request, state));
    if (!steamId) return "falhou";
    return (await linkSteam(viewer.id, steamId)) ? "conectada" : "ocupada";
  } catch (e) {
    console.error("[steam]", e instanceof Error ? e.message : e);
    return "falhou";
  }
}

export async function GET(request: NextRequest) {
  const response = NextResponse.redirect(`${siteOrigin(request)}/configuracoes?steam=${await connect(request)}#steam`);
  response.cookies.delete({ name: STATE_COOKIE, path: "/api/steam" });
  return response;
}
