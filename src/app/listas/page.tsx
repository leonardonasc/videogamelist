import type { Metadata } from "next";
import Link from "next/link";
import { ListCard } from "@/components/list-card";
import { Empty, first, Pager, PageTitle, Pills, toPage } from "@/components/ui";
import { getViewer } from "@/server/auth";
import { getLists } from "@/server/queries";

export const metadata: Metadata = { title: "Listas" };
const SIZE = 18;

export default async function ListsPage({ searchParams }: PageProps<"/listas">) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const recent = first(params.ordem) === "recentes";
  const page = toPage(params.pagina);
  const lists = await getLists({ popular: !recent, limit: SIZE + 1, offset: (page - 1) * SIZE });
  return (
    <div className="wrap">
      <PageTitle actions={<Link href={viewer ? "/listas/nova" : "/entrar?voltar=/listas/nova"} className="btn btn-primary">Criar lista</Link>}>Listas</PageTitle>
      <div className="mt-4 mb-6">
        <Pills items={[
          { href: "/listas", label: "Populares", active: !recent },
          { href: "/listas?ordem=recentes", label: "Recentes", active: recent },
        ]} />
      </div>
      {lists.length ? (
        <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 md:grid-cols-3">{lists.slice(0, SIZE).map((l) => <ListCard key={l.id} list={l} />)}</div>
      ) : (
        <Empty>Nenhuma lista pública ainda. A primeira pode ser a sua.</Empty>
      )}
      <Pager page={page} hasNext={lists.length > SIZE} href={(p) => `/listas?${recent ? "ordem=recentes&" : ""}pagina=${p}`} />
    </div>
  );
}
