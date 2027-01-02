import { CircleCheck, Heart, Library, ListPlus, PenLine, Star, Trophy, Users } from "lucide-react";
import type { ComponentType } from "react";
import { type CountKey, type Mission, STEP_COLORS, STEP_XP } from "@/lib/progress";

const ICONS: Record<CountKey, ComponentType<{ className?: string }>> = {
  games: Library,
  liked: Heart,
  rated: Star,
  reviewed: PenLine,
  completed: CircleCheck,
  platinums: Trophy,
  lists: ListPlus,
  friends: Users,
};

const number = (n: number) => n.toLocaleString("pt-BR");
const goal = (m: Mission, target: number) => `${m.verb} ${number(target)} ${target === 1 ? m.one : m.many}`;

/** Badge da missão na cor da última etapa concluída; cinza enquanto não há nenhuma. */
function Badge({ mission: m, size }: { mission: Mission; size: number }) {
  const Icon = ICONS[m.key];
  const color = m.done ? STEP_COLORS[m.done - 1] : "var(--c-control)";
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[22%] border-2"
      style={{ width: size, height: size, borderColor: color, color: m.done ? color : "var(--c-mute)", background: `color-mix(in oklab, ${color} 18%, var(--c-bg))` }}
    >
      <Icon className="size-1/2" />
    </span>
  );
}

/** Badges já conquistadas, para o perfil. */
export function MissionBadges({ missions }: { missions: Mission[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {missions.filter((m) => m.done).map((m) => {
        const text = `${m.label}: ${goal(m, m.targets[m.done - 1])} (etapa ${m.done} de ${m.targets.length})`;
        return <li key={m.key} title={text}><Badge mission={m} size={44} /><span className="sr-only">{text}</span></li>;
      })}
    </ul>
  );
}

export function MissionList({ missions }: { missions: Mission[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {missions.map((m) => {
        const target = m.next ?? m.targets[m.targets.length - 1];
        return (
          <li key={m.key} className="flex gap-4 rounded-md border border-line bg-panel p-4">
            <Badge mission={m} size={56} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold text-ink">{m.label}</h3>
                <span className="text-sm whitespace-nowrap text-mute">{m.done} de {m.targets.length}</span>
              </div>
              <p className="text-[15px]">{goal(m, target)}</p>
              <div aria-hidden className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(m.n / target, 1) * 100}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between gap-3 text-sm tabular-nums">
                <span>{number(m.n)} de {number(target)}</span>
                <span className="text-ink">{m.next ? `+${number(STEP_XP[m.done])} XP` : "Completa"}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
