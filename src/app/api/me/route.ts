import { getViewer } from "@/server/auth";
import { getMyLibrary, getUnreadCount } from "@/server/queries";

const headers = { "Cache-Control": "private, no-store" };

/** Estado da conta para os menus. Com ?unread, só o contador de notificações. */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json(null, { status: 401, headers });
  if (new URL(request.url).searchParams.has("unread")) {
    return Response.json({ unread: await getUnreadCount(viewer.id) }, { headers });
  }
  return Response.json(await getMyLibrary(viewer.id), { headers });
}
