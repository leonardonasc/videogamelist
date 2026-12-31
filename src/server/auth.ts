import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  // O perfil só muda pelas server actions, que validam cada campo.
  disabledPaths: ["/update-user", "/is-username-available"],
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 20,
      usernameValidator: (value) => /^[a-zA-Z0-9_]+$/.test(value),
    }),
  ],
});

export type Viewer = { id: string; name: string; username: string; image: string | null };

/** Usuário logado (ou null). Uma consulta por request, por mais componentes que chamem. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const requestHeaders = await headers();
  await io(); // a validação da sessão compara datas, então só roda no request
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, name, image } = session.user;
  const handle = (session.user as { username?: string | null }).username;
  return handle ? { id, name, username: handle, image: image ?? null } : null;
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/entrar");
  return viewer;
}
