import Link from "next/link";
import { notFound } from "next/navigation";
import { DiaryRow } from "@/components/diary-row";
import { Empty, Pager, toPage } from "@/components/ui";
import { formatDay } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getReviews, getUser, type Review } from "@/server/queries";

const SIZE = 50;

export default async function DiaryPage({ params, searchParams }: PageProps<"/u/[username]/diario">) {
  const [viewer, { username }, query] = await Promise.all([getViewer(), params, searchParams]);
  const user = await getUser(username);
  if (!user) notFound();
  const page = toPage(query.pagina);
  const logs = await getReviews({ userIds: [user.id], diary: true, viewerId: viewer?.id, limit: SIZE + 1, offset: (page - 1) * SIZE });
  const months = new Map<string, Review[]>();
  for (const log of logs.slice(0, SIZE)) {
    const month = log.playedOn!.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), log]);
  }
  if (!logs.length) {
    return (
      <div className="mt-6">
        <Empty>
          O diário está vazio.
          {viewer?.id === user.id && <> Use “Registrar” no topo da página, ou <Link href="/jogos" className="link font-semibold">escolha um jogo</Link>.</>}
        </Empty>
      </div>
    );
  }
  return (
    <div className="mt-6">
      {[...months].map(([month, items]) => (
        <section key={month} className="mb-8">
          <h2 className="border-b border-line pb-1.5 font-serif text-xl font-bold text-ink first-letter:uppercase">
            {formatDay(`${month}-01`, { month: "long", year: "numeric" })}
          </h2>
          <ul className="divide-y divide-line">{items.map((log) => <DiaryRow key={log.id} log={log} />)}</ul>
        </section>
      ))}
      <Pager page={page} hasNext={logs.length > SIZE} href={(p) => `/u/${user.username}/diario?pagina=${p}`} />
    </div>
  );
}
