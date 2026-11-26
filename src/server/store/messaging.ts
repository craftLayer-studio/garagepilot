import { eq, and } from "drizzle-orm";
import { maySend, type MessageCategory } from "@/domain";
import type { DB, Tx } from "../db/client";
import { customers, outbox } from "../db/schema";
import { newId } from "./ids";

export interface OutgoingMessage {
  orgId: string;
  customerId: string;
  category: MessageCategory;
  template: string;
  body: string;
  link?: string;
  refId?: string;
}

export interface SendResult {
  status: "simulated" | "blocked_no_consent";
  outboxId: string;
}

/**
 * Messaging adapter seam. The only adapter in the MVP is `simulated`: it writes the message to the
 * outbox table, shown in the app, and never calls WhatsApp/SMS providers. A real BSP adapter would
 * implement the same function and record the provider's message id.
 */
export interface MessageAdapter {
  readonly name: string;
  deliver(msg: { toPhone: string; body: string; link?: string }): Promise<"simulated" | "sent">;
}

export const simulatedAdapter: MessageAdapter = {
  name: "simulated",
  async deliver() {
    return "simulated";
  },
};

/**
 * Send a message to a customer if their consent allows it. Service messages need the service-updates
 * opt-in; marketing needs the marketing opt-in. Blocked messages are logged so staff can see why.
 */
export async function sendToCustomer(db: DB | Tx, msg: OutgoingMessage, adapter = simulatedAdapter): Promise<SendResult> {
  const [c] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.orgId, msg.orgId), eq(customers.id, msg.customerId)));
  if (!c) throw new Error("customer missing");
  const allowed = maySend(msg.category, { service_updates: c.consentService, marketing: c.consentMarketing });
  const outboxId = newId();
  const status = allowed ? await adapter.deliver({ toPhone: c.phone, body: msg.body, link: msg.link }) : "blocked_no_consent";
  await db.insert(outbox).values({
    id: outboxId,
    orgId: msg.orgId,
    channel: "whatsapp",
    category: msg.category,
    template: msg.template,
    toPhone: c.phone,
    customerId: c.id,
    body: msg.body,
    link: msg.link ?? null,
    status: status === "sent" ? "sent" : status,
    refId: msg.refId ?? null,
  });
  return { status: status === "blocked_no_consent" ? "blocked_no_consent" : "simulated", outboxId };
}

/** wa.me click-to-chat link: a free interim path that opens WhatsApp with the text filled in. */
export function waMeLink(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}
