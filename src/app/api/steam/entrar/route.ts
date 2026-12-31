import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getViewer } from "@/server/auth";
import { steamEnabled, steamLoginUrl } from "@/server/steam";
import { siteOrigin, STATE_COOKIE, steamReturnUrl } from "@/server/steam-return";

/** Leva para a página de login da Steam, que confirma de quem é a conta sem passar a senha para cá. */
export async function GET(request: Request) {
  const origin = siteOrigin(request);
  if (!(await getViewer())) return NextResponse.redirect(`${origin}/entrar?voltar=/configuracoes`);
  if (!steamEnabled) return NextResponse.redirect(`${origin}/configuracoes?steam=desligada#steam`);
  const state = randomBytes(24).toString("hex");
  const response = NextResponse.redirect(steamLoginUrl(steamReturnUrl(request, state)));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/api/steam",
    maxAge: 15 * 60,
  });
  return response;
}
