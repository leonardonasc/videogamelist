import "server-only";
import { randomInt } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { and, eq, gt, sql } from "drizzle-orm";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { slugify } from "./external";

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
export const googleEnabled = !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

/** Nome de usuário provisório para quem chega pelo Google; a pessoa troca em seguida, em /bem-vindo. */
async function freeUsername(name: string) {
  const base = slugify(name.trim().split(/\s+/)[0] ?? "").replaceAll("-", "_").slice(0, 12) || "jogador";
  for (let i = 0; i < 5; i++) {
    const username = `${base}_${randomInt(1000, 1_000_000)}`;
    const [taken] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.username, username));
    if (!taken) return username;
  }
  throw new Error("Não achei um nome de usuário livre.");
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  socialProviders: googleEnabled ? { google: { clientId: GOOGLE_CLIENT_ID!, clientSecret: GOOGLE_CLIENT_SECRET!, prompt: "select_account" } } : {},
  account: {
    updateAccountOnSignIn: false,
    // Quem já entrou pode vincular um Google com outro e-mail. Sem ter entrado, o mesmo e-mail não basta:
    // aqui os e-mails não são confirmados, então a conta pode ter sido criada por outra pessoa.
    accountLinking: { allowDifferentEmails: true, disableImplicitLinking: true },
  },
  onAPIError: { errorURL: "/entrar" },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if ("username" in user && user.username) return;
          // Nome e foto do Google não vão para o perfil, que é público.
          const username = await freeUsername(user.name);
          return { data: { ...user, username, displayUsername: username, name: username, image: null } };
        },
      },
    },
    account: {
      create: {
        // O Google só serve para entrar: não guarda as chaves de acesso à conta de lá.
        before: async (account) => ({
          data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
        }),
      },
    },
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

/** Formas de entrar que a conta tem. */
export async function getSignInMethods(userId: string) {
  const { account } = schema;
  const [row] = await db
    .select({
      google: sql<number>`(count(*) filter (where ${account.providerId} = 'google'))::int`,
      password: sql<number>`(count(*) filter (where ${account.providerId} = 'credential' and ${account.password} is not null))::int`,
    })
    .from(account)
    .where(eq(account.userId, userId));
  return { google: row.google > 0, password: row.password > 0 };
}

/** Quem acabou de chegar pelo Google ainda pode escolher o nome de usuário. Quem se cadastrou com senha já escolheu. */
export async function canChooseUsername(userId: string) {
  const { user } = schema;
  const [[recent], methods] = await Promise.all([
    db.select({ id: user.id }).from(user).where(and(eq(user.id, userId), gt(user.createdAt, sql`now() - interval '1 day'`))),
    getSignInMethods(userId),
  ]);
  return !!recent && methods.google && !methods.password;
}
