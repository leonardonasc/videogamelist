import { ThumbsUp } from "lucide-react";

/** As mesmas faixas da Steam: positivas, neutras e negativas. */
export const scoreColor = (score: number) => (score >= 70 ? "text-green" : score >= 40 ? "text-yellow" : "text-red");

export function SteamScore({ score }: { score: number | undefined }) {
  if (score === undefined) return null;
  return (
    <p title={`${score}% das análises na Steam são positivas`} className="mt-1 flex items-center gap-1.5 text-sm tabular-nums">
      <ThumbsUp aria-hidden className={`size-3.5 ${scoreColor(score)}`} />
      {score}%<span className="sr-only"> de análises positivas na Steam</span>
    </p>
  );
}
