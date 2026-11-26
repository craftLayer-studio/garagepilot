import { handle, requireStaff } from "@/server/http";
import { DESK, listOutbox, waMeLink } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const rows = await listOutbox(db, ctx);
    return {
      now: Date.now(),
      messages: rows.map((m) => ({
        ...m,
        createdAt: m.createdAt.getTime(),
        waLink: m.status === "blocked_no_consent" ? null : waMeLink(m.toPhone, m.link ? `${m.body} ${m.link}` : m.body),
      })),
    };
  });
}
