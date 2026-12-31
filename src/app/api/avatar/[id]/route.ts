import { eq } from "drizzle-orm";
import { db } from "@/db";
import { avatars } from "@/db/schema";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [avatar] = await db.select().from(avatars).where(eq(avatars.userId, id));
  if (!avatar) return new Response(null, { status: 404 });
  return new Response(Buffer.from(avatar.base64, "base64"), {
    headers: {
      "Content-Type": avatar.mime,
      "X-Content-Type-Options": "nosniff",
      // A URL muda (?v=) a cada troca de foto.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
