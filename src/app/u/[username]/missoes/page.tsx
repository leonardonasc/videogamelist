import { notFound } from "next/navigation";
import { MissionList } from "@/components/missions";
import { Section } from "@/components/ui";
import { XP_RULES } from "@/lib/progress";
import { getPlayer } from "@/server/progress";
import { getUser } from "@/server/queries";

export default async function MissionsPage({ params }: PageProps<"/u/[username]/missoes">) {
  const user = await getUser((await params).username);
  if (!user) notFound();
  const { level, xp, missions } = await getPlayer(user.id);
  const [done, total] = [missions.reduce((n, m) => n + m.done, 0), missions.reduce((n, m) => n + m.targets.length, 0)];
  return (
    <>
      <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
        {[[level, "nível"], [xp, "XP"], [`${done} de ${total}`, "etapas concluídas"]].map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm">{label}</dt>
            <dd className="font-serif text-3xl font-bold text-ink">{value.toLocaleString("pt-BR")}</dd>
          </div>
        ))}
      </dl>
      <Section title="Missões"><MissionList missions={missions} /></Section>
      <Section title="Como ganhar XP">
        <ul className="grid gap-x-12 gap-y-1.5 text-[15px] sm:grid-cols-2">
          {XP_RULES.map((r) => <li key={r.key} className="flex justify-between gap-3">{r.label}<span className="text-ink tabular-nums">+{r.xp} XP</span></li>)}
        </ul>
        <p className="mt-3 text-sm text-mute">Cada jogo conta uma vez por ação. Tirar a nota, a curtida ou a review tira também o XP dela.</p>
      </Section>
    </>
  );
}
