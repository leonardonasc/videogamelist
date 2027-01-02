import { CircleCheck, Trophy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatPercent, plural, RARITIES, type RarityKey, rarityOf } from "@/lib/shared";
import type { Unlock } from "@/server/achievements";
import type { Achievement } from "@/server/steam";
import { Secret } from "./secret";

/** O servidor antigo da Steam não recebe os ícones das conquistas novas, e há endereços dele já gravados no banco. */
const iconUrl = (url: string) => url.replace("https://cdn.akamai.steamstatic.com/steamcommunity/public/images/", "https://shared.akamai.steamstatic.com/community_assets/images/");

export function AchievementIcon({ icon, size = 48, locked }: { icon: string | null; size?: number; locked?: boolean }) {
  const look = `shrink-0 rounded-[4px] bg-raised ${locked ? "opacity-45 grayscale" : ""}`;
  return icon ? (
    // eslint-disable-next-line @next/next/no-img-element -- a Steam já entrega o ícone com 64px
    <img src={iconUrl(icon)} alt="" width={size} height={size} loading="lazy" className={`${look} object-cover`} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={`${look} flex items-center justify-center`} style={{ width: size, height: size }}><Trophy className="size-1/2 text-mute" /></span>
  );
}

function Rarity({ percent, compact }: { percent: number; compact?: boolean }) {
  const rarity = rarityOf(percent);
  return (
    <span title={compact ? rarity.label : undefined} className="flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span className="size-2 rounded-full" style={{ background: rarity.color }} />
      <span className={compact ? "sr-only" : ""}>{rarity.label}</span>
      <span className="text-ink tabular-nums">{formatPercent(percent)}</span>
    </span>
  );
}

const dayOf = (date: Date) => date.toLocaleDateString("pt-BR", { dateStyle: "medium", timeZone: "America/Sao_Paulo" });

/** Linha com a arte em destaque e a raridade embaixo dela. `unlockedAt`: undefined não tem, null tem mas a Steam não sabe quando. */
export function AchievementRow({ achievement: a, unlockedAt, track }: { achievement: Achievement; unlockedAt?: Date | null; track: boolean }) {
  const has = unlockedAt !== undefined;
  const rarity = rarityOf(a.percent);
  const common = rarity.key === "comum";
  return (
    <li className="flex gap-4 border-b border-line p-3 last:border-0 sm:p-4">
      <div className="w-24 shrink-0 sm:w-32">
        <div className={`relative flex h-18 items-center justify-center overflow-hidden rounded-t-[4px] bg-raised sm:h-20 ${track && !has ? "opacity-50 grayscale" : ""}`}>
          {a.icon && (
            // eslint-disable-next-line @next/next/no-img-element -- a própria arte, desfocada, preenche as laterais
            <img src={iconUrl(a.icon)} alt="" loading="lazy" className="absolute inset-0 size-full scale-150 object-cover opacity-60 blur-lg" />
          )}
          <span className="relative"><AchievementIcon icon={a.icon} size={60} /></span>
        </div>
        <p
          className={`flex justify-between gap-1 rounded-b-[4px] px-2 py-0.5 text-xs font-bold ${common ? "text-control-ink" : "text-bg"}`}
          style={{ background: common ? "var(--c-control)" : rarity.color }}
        >
          <span>{rarity.label}</span>
          <span className="tabular-nums">{formatPercent(a.percent)}</span>
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-[17px] leading-snug font-semibold break-words text-ink">{a.name}</h3>
        <div className="mt-0.5 text-[15px] break-words">
          {a.hidden && !has ? <Secret>{a.description ?? "A Steam não conta o que é preciso fazer."}</Secret> : a.description}
        </div>
        {has && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-green">
            <CircleCheck aria-hidden className="size-4" /> {unlockedAt ? `Desbloqueada em ${dayOf(unlockedAt)}` : "Desbloqueada"}
          </p>
        )}
      </div>
    </li>
  );
}

export function AchievementList({ children }: { children: ReactNode }) {
  return <ul className="overflow-hidden rounded-md border border-line bg-panel">{children}</ul>;
}

/** Conquista de alguém, com o jogo de onde veio. */
export function UnlockItem({ unlock: u }: { unlock: Unlock }) {
  return (
    <li className="flex items-center gap-3">
      <AchievementIcon icon={u.icon} size={40} />
      <div className="min-w-0 flex-1 leading-snug">
        <p title={u.hidden ? undefined : (u.description ?? undefined)} className="truncate text-[15px] text-ink">{u.name}</p>
        <Link href={`/jogo/${u.game.slug}/conquistas`} className="block truncate text-sm hover:text-ink">{u.game.name}</Link>
      </div>
      <Rarity percent={u.percent} compact />
    </li>
  );
}

export function RarityBar({ counts }: { counts: Record<RarityKey, number> }) {
  const present = RARITIES.filter((r) => counts[r.key]);
  return (
    <div>
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {present.map((r) => <div key={r.key} style={{ flexGrow: counts[r.key], background: r.color }} />)}
      </div>
      <ul className="mt-3 space-y-1 text-[15px]">
        {RARITIES.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: r.color }} />
            {r.plural}
            <span className="ml-auto text-ink tabular-nums">{counts[r.key].toLocaleString("pt-BR")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Progress({ done, total, label }: { done: number; total: number; label?: ReactNode }) {
  const percent = total ? Math.floor((done / total) * 100) : 0;
  return (
    <div>
      <p className="flex justify-between gap-3 text-sm">
        <span>{label ?? `${done} de ${total}`}</span>
        <span className="text-ink tabular-nums">{percent}%</span>
      </p>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
        <div className={`h-full rounded-full ${done === total ? "bg-orange" : "bg-accent"}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Quanto o jogo pede de quem quer tudo, medido pela conquista mais rara. */
export function Dedication({ rarest }: { rarest: number }) {
  // Escala logarítmica: de 10% para 1% o salto é tão grande quanto de 100% para 10%.
  const position = Math.min(Math.max(-Math.log10(Math.max(rarest, 0.1) / 100) / 2, 0), 1) * 100;
  return (
    <div>
      <div aria-hidden className="relative h-2 rounded-full bg-linear-to-r from-green via-blue to-orange">
        <span className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-bg bg-ink" style={{ left: `clamp(8px, ${position}%, calc(100% - 8px))` }} />
      </div>
      <p aria-hidden className="mt-2 flex justify-between text-xs text-mute"><span>Tranquilo</span><span>Capricho</span><span>Dedicação</span></p>
      <p className="mt-2 text-sm">A mais rara está com {formatPercent(rarest)} dos jogadores da Steam.</p>
    </div>
  );
}

/** Quantas conquistas há em cada faixa de 10% de jogadores: mostra onde as pessoas param. */
export function Breakdown({ percents }: { percents: number[] }) {
  const bins = Array.from({ length: 10 }, (_, i) => percents.filter((p) => Math.min(Math.floor(p / 10), 9) === i).length);
  const peak = Math.max(...bins, 1);
  return (
    <div>
      <div className="flex h-20 items-end gap-1">
        {bins.map((n, i) => {
          const label = `${plural(n, "conquista", "conquistas")} com ${i * 10}% a ${i * 10 + 10}% dos jogadores`;
          return (
            <div key={i} role="img" aria-label={label} title={label} className="flex h-full flex-1 items-end">
              <div className="w-full rounded-t-[2px]" style={{ height: `${Math.max((n / peak) * 100, 2)}%`, background: rarityOf(i * 10 + 5).color }} />
            </div>
          );
        })}
      </div>
      <p aria-hidden className="mt-1 flex justify-between text-xs text-mute"><span>0%</span><span>dos jogadores</span><span>100%</span></p>
    </div>
  );
}
