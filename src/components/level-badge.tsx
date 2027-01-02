"use client";

import Link from "next/link";
import { Popover } from "radix-ui";
import { type Rank, rankOf, RANKS, XP_RULES, xpFor } from "@/lib/progress";

/** Estrela de `points` pontas centrada no emblema. */
const star = (points: number, inner: number) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : 20;
    const a = (i * Math.PI) / points - Math.PI / 2;
    return `${(22 + r * Math.cos(a)).toFixed(2)} ${(22 + r * Math.sin(a)).toFixed(2)}`;
  }).join("L")}Z`;

const SHAPES: Record<Rank["shape"], string> = {
  circle: "M22 4a18 18 0 1 1 0 36 18 18 0 1 1 0-36Z",
  shield: "M22 3 38 8v14c0 10-7 16-16 19C13 38 6 32 6 22V8Z",
  diamond: "M22 1.5 42.5 22 22 42.5 1.5 22Z",
  hexagon: "M22 2 40 12v20L22 42 4 32V12Z",
  octagon: "M14 3h16l11 11v16L30 41H14L3 30V14Z",
  star: star(8, 15.5),
  sun: star(14, 16.5),
  crown: "M3 11l10 7 9-15 9 15 10-7-4 30H7Z",
};

function Emblem({ rank, size, children }: { rank: Rank; size: number; children?: number }) {
  const digits = String(children ?? "").length;
  return (
    <svg aria-hidden viewBox="0 0 44 44" width={size} height={size} className="shrink-0">
      <path d={SHAPES[rank.shape]} fill={`color-mix(in oklab, ${rank.color} 26%, var(--c-bg))`} stroke={rank.color} strokeWidth="2.5" strokeLinejoin="round" />
      <text x="22" y={rank.shape === "crown" ? 29 : 22.5} textAnchor="middle" dominantBaseline="central" fontSize={digits > 2 ? 13 : 18} fontWeight="800" fill="var(--c-ink)">{children}</text>
    </svg>
  );
}

const number = (n: number) => n.toLocaleString("pt-BR");

/** Nível do perfil; ao clicar, mostra quanto falta para o próximo e como ganhar XP. */
export function LevelBadge({ level, xp, username }: { level: number; xp: number; username: string }) {
  const rank = rankOf(level);
  const [from, to] = [xpFor(level), xpFor(level + 1)];
  return (
    <Popover.Root>
      <Popover.Trigger aria-label={`Nível ${level}: ver progresso`} title={`Nível ${level}`} className="rounded hover:brightness-110">
        <Emblem rank={rank} size={28}>{level}</Emblem>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} aria-label="Nível do perfil" className="dialog z-40 w-80 rounded-lg border border-line bg-panel p-4 text-[15px] shadow-2xl">
          <div className="flex items-center gap-3">
            <Emblem rank={rank} size={52}>{level}</Emblem>
            <div className="min-w-0 leading-snug">
              <p className="font-semibold text-ink">Nível {level}</p>
              <p className="text-sm tabular-nums">{number(xp)} XP</p>
            </div>
          </div>
          <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full" style={{ width: `${((xp - from) / (to - from)) * 100}%`, background: rank.color }} />
          </div>
          <p className="mt-1.5 text-sm">Faltam {number(to - xp)} XP para o nível {level + 1}.</p>
          <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            {XP_RULES.map((r) => <li key={r.key} className="flex justify-between gap-3">{r.label}<span className="text-ink tabular-nums">+{r.xp}</span></li>)}
          </ul>
          <ul aria-label="Símbolos por nível" className="mt-3 flex justify-between border-t border-line pt-3">
            {RANKS.map((r) => (
              <li key={r.from} title={`A partir do nível ${r.from}`} className={level < r.from ? "opacity-35" : ""}><Emblem rank={r} size={32}>{r.from}</Emblem></li>
            ))}
          </ul>
          <Link href={`/u/${username}/missoes`} className="btn mt-4 w-full">Ver missões</Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
