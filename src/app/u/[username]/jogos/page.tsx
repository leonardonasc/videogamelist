import { notFound } from "next/navigation";
import { LibrarySearch } from "@/components/game-search";
import { ManageGames } from "@/components/manage-games";
import { LibraryGrid } from "@/components/library-grid";
import { Empty, first, Pager, Pills, toPage } from "@/components/ui";
import { STATUS, STATUSES } from "@/lib/shared";
import { hasLastPlayed } from "@/server/achievements";
import { getViewer } from "@/server/auth";
import { getLibrary, getUser, getUserStats, LIBRARY_SORTS } from "@/server/queries";

const SIZE = 70;

export default async function LibraryPage({ params, searchParams }: PageProps<"/u/[username]/jogos">) {
  const [{ username }, query, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const user = await getUser(username);
  if (!user) notFound();
  const status = STATUSES.find((s) => STATUS[s].path === first(query.status));
  const dated = await hasLastPlayed(user.id);
  const sorts = LIBRARY_SORTS.filter((s) => s.key !== "jogados" || dated);
  const sort = sorts.find((s) => s.key === first(query.ordem))?.key ?? "recentes";
  const page = toPage(query.pagina);
  const search = (first(query.q) ?? "").trim().slice(0, 80);
  const [items, stats] = await Promise.all([
    getLibrary(user.id, { status, sort, query: search, limit: SIZE + 1, offset: (page - 1) * SIZE }),
    getUserStats(user.id),
  ]);
  const href = (s?: string, o: string = sort, p = 1) => {
    const qs = new URLSearchParams({ ...(s && { status: s }), ...(o !== "recentes" && { ordem: o }), ...(search && { q: search }), ...(p > 1 && { pagina: String(p) }) }).toString();
    return `/u/${user.username}/jogos${qs ? `?${qs}` : ""}`;
  };
  const path = status && STATUS[status].path;
  return (
    <div className="mt-6">
      <div className="mb-5 space-y-2 border-b border-line pb-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <LibrarySearch
            key={`${status}|${sort}`}
            path={`/u/${user.username}/jogos`}
            params={{ ...(path && { status: path }), ...(sort !== "recentes" && { ordem: sort }) }}
            defaultValue={search}
          />
          {viewer?.id === user.id && <ManageGames />}
        </div>
        <Pills
          items={[
            { href: href(), label: `Todos ${stats.total}`, active: !status },
            ...STATUSES.map((s) => ({ href: href(STATUS[s].path), label: `${STATUS[s].label} ${stats.byStatus[s]}`, active: s === status })),
          ]}
        />
        <Pills items={sorts.map((s) => ({ href: href(path, s.key), label: s.label, active: s.key === sort }))} />
      </div>
      {items.length ? (
        <LibraryGrid key={href(path, sort, page)} items={items.slice(0, SIZE)} ownerId={user.id} details showHours={sort === "horas"} />
      ) : (
        <Empty>{search ? `Nenhum jogo com “${search}”${status ? ` em “${STATUS[status].label}”` : ""}.` : status ? `Nenhum jogo em “${STATUS[status].label}”.` : "Nenhum jogo na conta ainda."}</Empty>
      )}
      <Pager page={page} hasNext={items.length > SIZE} href={(p) => href(path, sort, p)} />
    </div>
  );
}
