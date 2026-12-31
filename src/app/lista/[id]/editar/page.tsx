import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListEditor } from "@/components/list-editor";
import { PageTitle } from "@/components/ui";
import { toId } from "@/lib/shared";
import { requireViewer } from "@/server/auth";
import { getListItems, getLists } from "@/server/queries";

export const metadata: Metadata = { title: "Editar lista" };

export default async function EditListPage({ params }: PageProps<"/lista/[id]/editar">) {
  const viewer = await requireViewer();
  const id = toId((await params).id);
  const [list] = id ? await getLists({ id, userId: viewer.id, viewerId: viewer.id }) : [];
  if (!list) notFound();
  const items = await getListItems(list.id);
  return (
    <div className="wrap">
      <PageTitle>Editar lista</PageTitle>
      <div className="mt-6">
        <ListEditor
          initial={{
            id: list.id,
            title: list.title,
            description: list.description ?? "",
            ranked: list.ranked,
            isPublic: list.isPublic,
            items: items.map((i) => ({ game: i.game, note: i.note ?? "" })),
          }}
        />
      </div>
    </div>
  );
}
