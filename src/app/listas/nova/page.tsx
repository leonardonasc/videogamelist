import type { Metadata } from "next";
import { ListEditor } from "@/components/list-editor";
import { first, PageTitle } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { getGame } from "@/server/games";

export const metadata: Metadata = { title: "Nova lista" };

export default async function NewListPage({ searchParams }: PageProps<"/listas/nova">) {
  await requireViewer();
  const slug = first((await searchParams).jogo);
  const game = slug ? await getGame(slug) : null;
  return (
    <div className="wrap">
      <PageTitle>Nova lista</PageTitle>
      <div className="mt-6">
        <ListEditor
          initial={{ title: "", description: "", ranked: false, isPublic: true, items: game ? [{ game, note: "" }] : [] }}
        />
      </div>
    </div>
  );
}
