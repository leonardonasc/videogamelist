import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AchievementList, AchievementRow, Breakdown, Dedication, Progress, RarityBar } from "@/components/achievements";
import { GameHeading } from "@/components/game-heading";
import { Empty, first, Pager, Pills, Section, toPage } from "@/components/ui";
import { RARITIES, rarityOf } from "@/lib/shared";
import { countRarities, getProgress } from "@/server/achievements";
import { getViewer } from "@/server/auth";
import { getGame, toCard } from "@/server/games";
import { getAchievements } from "@/server/steam";

export async function generateMetadata({ params }: PageProps<"/jogo/[slug]/conquistas">): Promise<Metadata> {
  const game = await getGame((await params).slug);
  return { title: game ? `Conquistas de ${game.name}` : "Jogo não encontrado" };
}

const SIZE = 100;
const SHOW = [
  { key: "todas", label: "Todas" },
  { key: "feitas", label: "Desbloqueadas" },
  { key: "faltam", label: "Faltando" },
];
const SORTS = [
  { key: "comuns", label: "Mais comuns" },
  { key: "raras", label: "Mais raras" },
  { key: "jogo", label: "Ordem do jogo" },
];

export default async function AchievementsPage({ params, searchParams }: PageProps<"/jogo/[slug]/conquistas">) {
  const [{ slug }, query, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const game = await getGame(slug);
  if (!game) notFound();
  const [all, progress] = await Promise.all([
    getAchievements(game.id),
    viewer ? getProgress(viewer.id, game.id) : null,
  ]);
  const heading = <GameHeading game={toCard(game)} steamAppId={game.steamAppId} />;
  if (!all.length) {
    return <>{heading}<div className="mt-8"><Empty>{game.steamAppId ? "Este jogo não tem conquistas na Steam." : "Só jogos que estão na Steam têm a lista de conquistas."}</Empty></div></>;
  }

  const show = progress ? (SHOW.find((s) => s.key === first(query.mostrar))?.key ?? "todas") : "todas";
  const rarity = RARITIES.find((r) => r.key === first(query.raridade))?.key;
  const sort = SORTS.find((s) => s.key === first(query.ordem))?.key ?? "comuns";
  const page = toPage(query.pagina);
  const href = (change: { mostrar?: string; raridade?: string; ordem?: string; pagina?: number }) => {
    const next = { mostrar: show, raridade: rarity, ordem: sort, ...change };
    const qs = new URLSearchParams({
      ...(next.mostrar !== "todas" && { mostrar: next.mostrar }),
      ...(next.raridade && { raridade: next.raridade }),
      ...(next.ordem !== "comuns" && { ordem: next.ordem }),
      ...(next.pagina && next.pagina > 1 && { pagina: String(next.pagina) }),
    }).toString();
    return `/jogo/${game.slug}/conquistas${qs ? `?${qs}` : ""}`;
  };
  const counts = countRarities(all.map((a) => a.percent));
  const found = all
    .filter((a) => (show === "todas" || progress!.unlocks.has(a.key) === (show === "feitas")) && (!rarity || rarityOf(a.percent).key === rarity))
    .sort((a, b) => (sort === "jogo" ? 0 : sort === "raras" ? a.percent - b.percent : b.percent - a.percent) || a.position - b.position);
  const items = found.slice((page - 1) * SIZE, page * SIZE);
  // Jogo recém-lançado aparece com tudo em 0% até a Steam ter números.
  const rarest = Math.min(...all.map((a) => a.percent));
  const measured = all.some((a) => a.percent > 0);

  return (
    <>
      {heading}
      <div className="grid gap-x-10 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="order-2 mt-6 md:order-1">
          <div className="mb-4 space-y-2">
            {progress && <Pills items={SHOW.map((s) => ({ href: href({ mostrar: s.key }), label: s.label, active: s.key === show }))} />}
            <Pills
              items={[
                { href: href({ raridade: undefined }), label: "Qualquer raridade", active: !rarity },
                ...RARITIES.filter((r) => counts[r.key]).map((r) => ({ href: href({ raridade: r.key }), label: r.plural, active: r.key === rarity })),
              ]}
            />
            <Pills items={SORTS.map((s) => ({ href: href({ ordem: s.key }), label: s.label, active: s.key === sort }))} />
          </div>
          {items.length ? (
            <AchievementList>{items.map((a) => <AchievementRow key={a.key} achievement={a} unlockedAt={progress?.unlocks.get(a.key)} track={!!progress} />)}</AchievementList>
          ) : (
            <div className="mt-6"><Empty>{show === "faltam" && !rarity ? "Não falta nenhuma. Você platinou este jogo." : "Nenhuma conquista com esses filtros."}</Empty></div>
          )}
          <Pager page={page} hasNext={found.length > page * SIZE} href={(p) => href({ pagina: p })} />
        </div>
        <aside className="order-1 md:order-2">
          <Section title="Seu progresso" className="mt-6!">
            {progress ? (
              <Progress done={progress.unlocks.size} total={all.length} />
            ) : (
              <p className="text-[15px]">
                {viewer ? <><Link href="/configuracoes#steam" className="link font-semibold">Conecte a Steam</Link> para ver o que você já desbloqueou.</> : <><Link href={`/entrar?voltar=/jogo/${game.slug}/conquistas`} className="link font-semibold">Entre</Link> para acompanhar as suas.</>}
              </p>
            )}
          </Section>
          <div className="hidden md:block">
            <Section title="Raridade"><RarityBar counts={counts} /></Section>
            {measured && <Section title="Para platinar"><Dedication rarest={rarest} /></Section>}
            {measured && <Section title="Até onde as pessoas vão"><Breakdown percents={all.map((a) => a.percent)} /></Section>}
          </div>
        </aside>
      </div>
    </>
  );
}
