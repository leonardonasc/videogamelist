import { CircleCheck, Clock, Gem, type LucideIcon, ThumbsUp, Trophy, Users } from "lucide-react";
import { formatHours, plural } from "@/lib/shared";
import { getMemberNumbers } from "@/server/achievements";
import { scoreColor } from "./steam-score";
import { getAchievements, getPlayersNow, getSteamReviews } from "@/server/steam";

type Props = { gameId: number; steamAppId: number | null };

/** Os números do jogo em destaque, embaixo do título de todas as abas. */
export async function GameNumbers({ gameId, steamAppId }: Props) {
  const [members, all, playing, reviews] = await Promise.all([
    getMemberNumbers(gameId),
    steamAppId ? getAchievements(gameId) : [],
    steamAppId ? getPlayersNow(steamAppId) : null,
    steamAppId ? getSteamReviews(steamAppId) : null,
  ]);
  const chips: { icon: LucideIcon; color: string; value: string; label: string }[] = [];
  const add = (icon: LucideIcon, color: string, n: number | null, label: string, text?: string) => {
    if (n) chips.push({ icon, color, value: text ?? n.toLocaleString("pt-BR"), label });
  };
  if (reviews) add(ThumbsUp, scoreColor(reviews.percent), reviews.total, `positivas em ${plural(reviews.total, "análise", "análises")} na Steam`, `${reviews.percent}%`);
  add(Trophy, "text-orange", all.length, all.length === 1 ? "conquista" : "conquistas");
  add(Users, "text-blue", playing, "na Steam agora");
  add(CircleCheck, "text-green", members.finished, members.finished === 1 ? "finalizou" : "finalizaram");
  add(Gem, "text-purple", members.perfect, members.perfect === 1 ? "platina" : "platinas");
  add(Clock, "text-yellow", members.hours, "em média aqui", formatHours(members.hours ?? 0));
  if (!chips.length) return null;
  return (
    <dl className="flex flex-wrap gap-2">
      {chips.map(({ icon: Icon, color, value, label }) => (
        <div key={label} className="flex flex-col-reverse rounded-md border border-line bg-panel px-3 py-1.5">
          <dt className="text-xs">{label}</dt>
          <dd className="flex items-center gap-1.5 text-[17px] leading-snug font-bold text-ink tabular-nums"><Icon aria-hidden className={`size-4 ${color}`} />{value}</dd>
        </div>
      ))}
    </dl>
  );
}
