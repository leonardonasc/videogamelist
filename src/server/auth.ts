import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  databaseHooks: {
    session: {
      delete: {
        // Sair ou trocar a senha vale na hora, mesmo com a sessão em cache.
        after: async (session) => {
          try {
            revalidateTag(`session:${session.userId}`, { expire: 0 });
          } catch {
            // Sessão vencida apagada durante uma leitura: não há o que invalidar ali.
          }
        },
      },
    },
  },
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

/** Confere a sessão no banco no máximo uma vez por minuto para cada cookie. */
async function readSession(cookie: string): Promise<Viewer | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  if (!session) {
    cacheLife("seconds");
    return null;
  }
  cacheTag(`session:${session.user.id}`);
  const { id, name, image } = session.user;
  const handle = (session.user as { username?: string | null }).username;
  return handle ? { id, name, username: handle, image: image ?? null } : null;
}

/** Usuário logado (ou null). Visitante sem cookie nem chega ao banco. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = (await cookies()).getAll().filter((c) => c.name.endsWith("better-auth.session_token"));
  if (!session.length) return null;
  return readSession(session.map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; "));
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/entrar");
  return viewer;
}
