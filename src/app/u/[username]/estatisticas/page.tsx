import { notFound } from "next/navigation";
import { ActivityCalendar } from "@/components/profile-charts";
import { Poster } from "@/components/poster";
import { Histogram } from "@/components/stars";
import { Empty, Section } from "@/components/ui";
import { STATUS, STATUSES } from "@/lib/shared";
import { getActivityCalendar, getUser, getUserBreakdown, getUserStats } from "@/server/queries";

const fmt = (n: number, digits = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits });

function Ranking({ rows }: { rows: { label: string; n: number; rating: number | null }[] }) {
  const peak = Math.max(...rows.map((r) => r.n), 1);
  return (
    <table className="w-full text-[15px]">
      <thead className="text-left text-sm text-mute">
        <tr><th className="font-normal">Nome</th><th className="w-1/3 font-normal">Jogos</th><th className="w-20 text-right font-normal">Média</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td className="max-w-0 truncate py-1 pr-3 text-ink" title={r.label}>{r.label}</td>
            <td>
              <span className="flex items-center gap-2">
                <span className="h-2.5 rounded-r-sm bg-bar" style={{ width: `${(r.n / peak) * 75}%` }} />
                <span className="tabular-nums">{r.n}</span>
              </span>
            </td>
            <td className="text-right whitespace-nowrap tabular-nums">{r.rating ? <><span className="text-star">★</span> {fmt(r.rating / 2, 1)}</> : "sem nota"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function StatsPage({ params }: PageProps<"/u/[username]/estatisticas">) {
  const user = await getUser((await params).username);
  if (!user) notFound();
  const [stats, breakdown, calendar] = await Promise.all([getUserStats(user.id), getUserBreakdown(user.id), getActivityCalendar(user.id)]);
  if (!stats.total && !stats.ratings.total) {
    return <div className="mt-6"><Empty>As estatísticas aparecem quando houver jogos na conta.</Empty></div>;
  }
  const { genres, developers, longest } = breakdown;
  // Inclui os anos sem jogos, para a distância entre as barras ser real.
  const byYear = new Map(breakdown.years.map((y) => [y.year, y.n]));
  const [from, to] = [breakdown.years[0]?.year ?? 0, breakdown.years.at(-1)?.year ?? -1];
  const years = Array.from({ length: to - from + 1 }, (_, i) => ({ year: from + i, n: byYear.get(from + i) ?? 0 }));
  const peakYear = Math.max(...years.map((y) => y.n), 1);
  return (
    <>
      <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
        {[
          [fmt(stats.total), "jogos na conta"],
          [fmt(stats.byStatus.completed), "finalizados"],
          [fmt(stats.hours, 1), "horas jogadas"],
          [fmt(stats.hours / 24, 1), "dias jogando"],
          [stats.ratings.average ? fmt(stats.ratings.average / 2, 2) : "sem notas", "nota média"],
        ].map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm">{label}</dt>
            <dd className="font-serif text-3xl font-bold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {stats.total > 0 && (
        <Section title="Por status">
          <div className="flex h-4 gap-0.5 overflow-hidden rounded-sm">
            {STATUSES.filter((s) => stats.byStatus[s]).map((s) => (
              <div key={s} title={`${STATUS[s].label}: ${stats.byStatus[s]}`} style={{ flexGrow: stats.byStatus[s], background: STATUS[s].color }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
            {STATUSES.map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: STATUS[s].color }} />
                {STATUS[s].label} <span className="text-ink tabular-nums">{stats.byStatus[s]}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div id="calendario" className="scroll-mt-20">
        <Section title="Calendário de atividade"><ActivityCalendar days={calendar} /></Section>
      </div>

      <div className="grid gap-x-12 md:grid-cols-2">
        <Section title="Distribuição das notas"><Histogram {...stats.ratings} /></Section>
        {years.length > 0 && (
          <Section title="Ano de lançamento dos jogos">
            <div className="flex h-16 items-end gap-0.5">
              {years.map((y) => (
                <div key={y.year} role="img" aria-label={`${y.year}: ${y.n}`} title={`${y.year}: ${y.n}`} className="flex h-full flex-1 items-end">
                  <div className="w-full rounded-t-[2px] bg-bar" style={{ height: `${(y.n / peakYear) * 100}%` }} />
                </div>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-sm text-mute"><span>{years[0].year}</span>{years.length > 1 && <span>{years[years.length - 1].year}</span>}</p>
          </Section>
        )}
        {genres.length > 0 && <Section title="Gêneros mais jogados"><Ranking rows={genres} /></Section>}
        {developers.length > 0 && <Section title="Estúdios mais jogados"><Ranking rows={developers} /></Section>}
      </div>
      {longest.length > 0 && (
        <Section title="Mais horas">
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {longest.map((l) => <li key={l.game.id}><Poster game={l.game} platinum={l.platinum} owner={{ id: user.id, status: l.status }} /><p className="mt-1 text-center text-sm">{fmt(l.hours!, 1)} h</p></li>)}
          </ul>
        </Section>
      )}
    </>
  );
}
