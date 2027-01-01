import { formatDay, plural } from "@/lib/shared";
import type { ActivityDay } from "@/server/queries";

/** Um jogo pode ter vários gêneros, então são barras, e não fatias de um total. */
export function GenreBars({ genres }: { genres: { label: string; n: number }[] }) {
  const peak = Math.max(...genres.map((g) => g.n), 1);
  return (
    <ul className="space-y-2 text-[15px]">
      {genres.map((g) => (
        <li key={g.label} title={`${g.label}: ${plural(g.n, "jogo", "jogos")}`} className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-2.5">
          <span className="truncate">{g.label}</span>
          <span aria-hidden className="h-2.5 rounded-r-[4px] bg-bar" style={{ width: `${(g.n / peak) * 100}%` }} />
          <span className="text-ink tabular-nums">{g.n}<span className="sr-only"> {g.n === 1 ? "jogo" : "jogos"}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** Faixas fixas: a cor quer dizer a mesma coisa em todos os perfis. */
const STEPS = [
  { from: 0, color: "var(--c-raised)", label: "nada" },
  { from: 1, color: "color-mix(in oklab, var(--c-accent) 35%, var(--c-raised))", label: "1" },
  { from: 2, color: "color-mix(in oklab, var(--c-accent) 55%, var(--c-raised))", label: "2 a 3" },
  { from: 4, color: "color-mix(in oklab, var(--c-accent) 77%, var(--c-raised))", label: "4 a 7" },
  { from: 8, color: "var(--c-accent)", label: "8 ou mais" },
];
const colorOf = (n: number) => STEPS.findLast((s) => n >= s.from)!.color;

/** Calendário no estilo do GitHub: uma coluna por semana, de domingo a sábado. */
export function ActivityCalendar({ days: all, weeks = 53 }: { days: ActivityDay[]; weeks?: number }) {
  // A última semana pode estar incompleta; as outras têm sempre sete dias.
  const total = Math.ceil(all.length / 7);
  const days = all.slice(Math.max(total - weeks, 0) * 7);
  const columns = Math.ceil(days.length / 7);
  const sum = days.reduce((n, d) => n + d.n, 0);
  const active = days.filter((d) => d.n).length;
  const grid = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  const firsts = Array.from({ length: columns }, (_, i) => days[i * 7].date);
  // O nome do mês fica na primeira semana que começa nele, se sobrar espaço até o próximo.
  const months = firsts
    .map((date, i) => ({ date, column: i, starts: i === 0 || date.slice(0, 7) !== firsts[i - 1].slice(0, 7) }))
    .filter((m) => m.starts)
    .filter((m, i, list) => (list[i + 1]?.column ?? columns) - m.column >= 2);
  const wide = columns > 30;
  const summary = sum
    ? `${plural(sum, "atividade", "atividades")} em ${plural(active, "dia", "dias")}`
    : `Nada ${wide ? "no último ano" : "nos últimos meses"}.`;
  return (
    <div>
      <div className={wide ? "overflow-x-auto pb-1" : "max-w-[300px]"}>
        <div className={wide ? "min-w-[640px]" : ""}>
          <div aria-hidden className="mb-1 grid h-4 gap-[3px] text-xs text-mute" style={grid}>
            {months.map((m) => (
              <span key={m.date} className="w-0 whitespace-nowrap" style={{ gridColumn: m.column + 1, gridRow: 1 }}>{formatDay(m.date, { month: "short" }).replace(".", "")}</span>
            ))}
          </div>
          <div role="img" aria-label={`Calendário de atividade: ${summary}`} className="grid grid-flow-col grid-rows-7 gap-[3px]" style={grid}>
            {days.map((d) => (
              <span
                key={d.date}
                title={`${formatDay(d.date)}: ${d.n ? plural(d.n, "atividade", "atividades") : "nada"}`}
                className="aspect-square rounded-[2px]"
                style={{ background: colorOf(d.n) }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className={`mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs ${wide ? "" : "max-w-[300px]"}`}>
        <p title="Conquistas desbloqueadas, registros no diário e mudanças de status">{summary}</p>
        <p aria-hidden className="flex items-center gap-[3px] text-mute">
          {wide && <span className="mr-1">Menos</span>}
          {STEPS.map((s) => <span key={s.from} title={`${s.label} no dia`} className="size-2.5 rounded-[2px]" style={{ background: s.color }} />)}
          {wide && <span className="ml-1">Mais</span>}
        </p>
      </div>
    </div>
  );
}
