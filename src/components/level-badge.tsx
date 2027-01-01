"use client";

import { Popover } from "radix-ui";
import { type Level, levelOf, LEVELS, plural } from "@/lib/shared";

const number = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n));

/** Emblema hexagonal com a quantidade de jogos que dá o nível. */
function Emblem({ level, size, locked }: { level: Level; size: number; locked?: boolean }) {
  const color = locked ? "var(--c-control)" : level.color;
  return (
    <svg aria-hidden viewBox="0 0 40 44" width={size} height={size * 1.1} className="shrink-0">
      <path d="M20 2 37 11.5v21L20 42 3 32.5v-21Z" fill={`color-mix(in oklab, ${color} 24%, var(--c-bg))`} stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 7.5 32.5 14.5v15L20 36.5 7.5 29.5v-15Z" fill="none" stroke={color} strokeOpacity=".4" strokeLinejoin="round" />
      <text x="20" y="22.5" textAnchor="middle" dominantBaseline="central" fontSize={number(level.from).length > 2 ? 13 : 17} fontWeight="800" fill={locked ? "var(--c-mute)" : "var(--c-ink)"}>{number(level.from)}</text>
    </svg>
  );
}

/** Nível do perfil pela quantidade de jogos; ao clicar, mostra todos os níveis. */
export function LevelBadge({ games }: { games: number }) {
  const level = levelOf(games);
  if (!level) return null;
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  const percent = next ? Math.floor(((games - level.from) / (next.from - level.from)) * 100) : 100;
  return (
    <Popover.Root>
      <Popover.Trigger aria-label={`Nível ${level.label}: ver todos os níveis`} className="flex items-center gap-1.5 rounded-full bg-raised py-0.5 pr-3 pl-1.5 text-sm font-semibold text-ink hover:brightness-110">
        <Emblem level={level} size={28} /> {level.label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} aria-label="Níveis do perfil" className="dialog z-40 w-72 rounded-lg border border-line bg-panel p-4 text-[15px] shadow-2xl">
          <div className="flex items-center gap-3">
            <Emblem level={level} size={48} />
            <div className="min-w-0 leading-snug">
              <p className="font-semibold text-ink">{level.label}</p>
              <p className="text-sm">{plural(games, "jogo", "jogos")} na conta</p>
            </div>
          </div>
          <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full" style={{ width: `${percent}%`, background: level.color }} />
          </div>
          <p className="mt-1.5 text-sm">{next ? `${next.from - games === 1 ? "Falta" : "Faltam"} ${plural(next.from - games, "jogo", "jogos")} para ${next.label}.` : "Último nível alcançado."}</p>
          <ul className="mt-3 space-y-1 border-t border-line pt-3">
            {LEVELS.map((l) => (
              <li key={l.from} aria-current={l === level || undefined} className={`flex items-center gap-2.5 ${l === level ? "font-semibold text-ink" : games < l.from ? "text-mute" : ""}`}>
                <Emblem level={l} size={22} locked={games < l.from} />
                {l.label}
                <span className="ml-auto text-sm font-normal tabular-nums">{plural(l.from, "jogo", "jogos")}</span>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
