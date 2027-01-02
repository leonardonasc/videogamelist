import Link from "next/link";
import { notFound } from "next/navigation";
import { ListCard } from "@/components/list-card";
import { Empty, Pager, toPage } from "@/components/ui";
import { getViewer } from "@/server/auth";
import { getLists, getUser } from "@/server/queries";

const SIZE = 18;

export default async function UserListsPage({ params, searchParams }: PageProps<"/u/[username]/listas">) {
  const [viewer, { username }, query] = await Promise.all([getViewer(), params, searchParams]);
  const user = await getUser(username);
  if (!user) notFound();
  const page = toPage(query.pagina);
  const lists = await getLists({ userId: user.id, viewerId: viewer?.id, limit: SIZE + 1, offset: (page - 1) * SIZE });
  return (
    <div className="mt-6">
      {viewer?.id === user.id && <p className="mb-5"><Link href="/listas/nova" className="btn btn-primary">Criar lista</Link></p>}
      {lists.length ? (
        <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 md:grid-cols-3">{lists.slice(0, SIZE).map((l) => <ListCard key={l.id} list={l} showOwner={false} />)}</div>
      ) : (
        <Empty>Nenhuma lista ainda.</Empty>
      )}
      <Pager page={page} hasNext={lists.length > SIZE} href={(p) => `/u/${user.username}/listas?pagina=${p}`} />
    </div>
  );
}
