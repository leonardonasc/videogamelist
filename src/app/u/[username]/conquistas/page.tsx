import Link from "next/link";
import { notFound } from "next/navigation";
import { Progress, RarityBar, UnlockItem } from "@/components/achievements";
import { Cover } from "@/components/cover";
import { Empty, first, Pager, Pills, Section, toPage } from "@/components/ui";
import { RemoveGame } from "@/components/manage-games";
import { formatHours, formatPercent, plural } from "@/lib/shared";
import { getSteamGames, getSteamSummary, getUnlocks, STEAM_SORTS } from "@/server/achievements";
import { getViewer } from "@/server/auth";
import { getUser } from "@/server/queries";

const SIZE = 30;

export default async function ProfileAchievementsPage({ params, searchParams }: PageProps<"/u/[username]/conquistas">) {
  const [{ username }, query, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const user = await getUser(username);
  if (!user) notFound();
  const steam = await getSteamSummary(user.id);
  if (!steam) {
    return (
      <div className="mt-6">
        <Empty>
          {viewer?.id === user.id ? (
            <>Ligue sua conta Steam para mostrar aqui suas conquistas e horas.<div className="mt-4"><Link href="/configuracoes#steam" className="btn btn-primary">Conectar a Steam</Link></div></>
          ) : (
            `${user.name} ainda não conectou a Steam.`
          )}
        </Empty>
      </div>
    );
  }
  const sort = STEAM_SORTS.find((s) => s.key === first(query.ordem))?.key ?? "recentes";
  const perfect = first(query.mostrar) === "platinas";
  const page = toPage(query.pagina);
  const [games, recent, rarest] = await Promise.all([
    getSteamGames(user.id, { sort, perfect, limit: SIZE + 1, offset: (page - 1) * SIZE }),
    getUnlocks(user.id, "recentes", 6),
    getUnlocks(user.id, "raras", 6),
  ]);
  const href = (ordem: string, p = 1, platinas = perfect) => {
    const qs = new URLSearchParams({ ...(platinas && { mostrar: "platinas" }), ...(ordem !== "recentes" && { ordem }), ...(p > 1 && { pagina: String(p) }) }).toString();
    return `/u/${user.username}/conquistas${qs ? `?${qs}` : ""}`;
  };
  const mine = viewer?.id === user.id;
  return (
    <>
      {mine && steam.pending > 0 && (
        <p className="mt-6 rounded-md border border-line bg-panel px-4 py-3 text-[15px]">
          {steam.pending === 1 ? "Falta" : "Faltam"} ler as conquistas de {plural(steam.pending, "jogo", "jogos")}. Se isso não mudar, confira se “Detalhes dos jogos” está Público na{" "}
          <a href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noreferrer" className="link underline underline-offset-4">privacidade da Steam</a> e{" "}
          <Link href="/configuracoes#steam" className="link underline underline-offset-4">sincronize de novo</Link>.
        </p>
      )}
      <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
        {[
          [steam.unlocked.toLocaleString("pt-BR"), steam.unlocked === 1 ? "conquista" : "conquistas"],
          [steam.perfect.toLocaleString("pt-BR"), steam.perfect === 1 ? "platina" : "platinas"],
          [steam.completion === null ? "0%" : formatPercent(steam.completion * 100), "conclusão média"],
          [formatHours(steam.minutes / 60), "na Steam"],
        ].map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm">{label}</dt>
            <dd className="font-serif text-3xl font-bold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-x-12 md:grid-cols-[minmax(0,1fr)_280px]">
        <Section title="Jogos na Steam">
          <div className="space-y-2">
          <Pills items={[{ href: href(sort, 1, false), label: `Todos ${steam.games}`, active: !perfect }, { href: href(sort, 1, true), label: `Platinas ${steam.perfect}`, active: perfect }]} />
          <Pills items={STEAM_SORTS.map((s) => ({ href: href(s.key), label: s.label, active: s.key === sort }))} />
          </div>
          {games.length ? (
            <ul className="mt-2">
              {games.slice(0, SIZE).map((g) => (
                <li key={g.game.id} className="flex items-center gap-4 border-b border-line py-3">
                  <Link href={`/jogo/${g.game.slug}/conquistas`} className="w-11 shrink-0"><Cover game={g.game} sizes="44px" /></Link>
                  <div className="min-w-0 flex-1">
                    <p className="mb-1 flex items-baseline justify-between gap-3">
                      <Link href={`/jogo/${g.game.slug}/conquistas`} className="link truncate font-semibold">{g.game.name}</Link>
                      <span className="shrink-0 text-sm tabular-nums">{formatHours(g.minutes / 60)}</span>
                    </p>
                    {g.total > 0 ? (
                      <Progress done={g.unlocked} total={g.total} label={`${g.unlocked} de ${g.total} conquistas`} />
                    ) : (
                      <p className="text-sm text-mute">{g.checked ? "Sem conquistas" : "Conquistas ainda não lidas"}</p>
                    )}
                  </div>
                  {mine && <RemoveGame game={g.game} />}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><Empty>{perfect ? "Nenhum jogo com todas as conquistas ainda." : steam.syncedAt ? "Nenhum jogo jogado na Steam." : "Os jogos aparecem depois da primeira sincronização."}</Empty></div>
          )}
          <Pager page={page} hasNext={games.length > SIZE} href={(p) => href(sort, p)} />
        </Section>
        <aside>
          {steam.unlocked > 0 && <Section title="Raridade"><RarityBar counts={steam.rarities} /></Section>}
          {rarest.length > 0 && <Section title="Mais raras"><ul className="space-y-3">{rarest.map((u) => <UnlockItem key={`${u.game.id}-${u.key}`} unlock={u} />)}</ul></Section>}
          {recent.length > 0 && <Section title="Últimas"><ul className="space-y-3">{recent.map((u) => <UnlockItem key={`${u.game.id}-${u.key}`} unlock={u} />)}</ul></Section>}
        </aside>
      </div>
    </>
  );
}
