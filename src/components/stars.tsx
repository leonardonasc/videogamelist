import { Heart, RotateCcw } from "lucide-react";
import { STATUS, type StatusKey } from "@/lib/shared";

const describe = (rating: number) => `Nota ${(rating / 2).toLocaleString("pt-BR")} de 5`;

/** Nota no estilo ★★★½ (1 a 10, em meias estrelas). */
export function Stars({ rating, className = "text-green" }: { rating: number | null; className?: string }) {
  if (!rating) return null;
  return (
    <span role="img" aria-label={describe(rating)} title={describe(rating)} className={`tracking-tight whitespace-nowrap ${className}`}>
      {"★".repeat(Math.floor(rating / 2))}
      {rating % 2 ? "½" : ""}
    </span>
  );
}

export function LikedMark({ liked }: { liked: boolean }) {
  return liked ? <Heart aria-label="Curtiu" className="inline size-3.5 shrink-0 fill-orange text-orange" /> : null;
}

export function ReplayMark({ replay }: { replay: boolean }) {
  return replay ? <RotateCcw aria-label="Jogou de novo" className="inline size-3.5 text-mute" /> : null;
}

export function StatusLabel({ status }: { status: StatusKey | null }) {
  if (!status) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className="size-2 rounded-full" style={{ background: STATUS[status].color }} />
      {STATUS[status].label}
    </span>
  );
}

export function Histogram({ histogram, average, total }: { histogram: number[]; average: number | null; total: number }) {
  const peak = Math.max(...histogram, 1);
  if (!total) return <p className="text-sm text-mute">Ainda sem notas.</p>;
  return (
    <div className="flex items-end gap-3">
      <div className="flex h-16 flex-1 items-end gap-px">
        {histogram.map((n, i) => (
          <div
            key={i}
            role="img"
            aria-label={`${describe(i + 1)}: ${n}`}
            title={`${describe(i + 1)}: ${n}`}
            className="flex h-full flex-1 items-end"
          >
            <div className="w-full rounded-t-[2px] bg-bar" style={{ height: `${Math.max((n / peak) * 100, 2)}%` }} />
          </div>
        ))}
      </div>
      <div className="text-center leading-tight">
        <p className="text-2xl text-ink tabular-nums">
          {((average ?? 0) / 2).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        </p>
        <p className="text-xs text-mute">{total.toLocaleString("pt-BR")} {total === 1 ? "nota" : "notas"}</p>
      </div>
    </div>
  );
}
