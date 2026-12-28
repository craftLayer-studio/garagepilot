"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDateTimeIST, formatPhone } from "@/domain";
import { useLive } from "@/lib/client";
import { ErrorBanner } from "./common";

type Msg = {
  id: string;
  createdAt: number;
  toPhone: string;
  template: string;
  category: string;
  status: string;
  body: string;
  link: string | null;
  waLink: string | null;
};

export function Outbox() {
  const { data, error } = useLive<{ messages: Msg[] }>("/api/outbox", 5000);
  if (!data) return <ErrorBanner error={error} />;
  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Heading level={1}>Message outbox</Heading>
        <Text color="secondary">
          Messages the app prepared. They are simulated, not sent: nothing goes to WhatsApp from here. Open the wa.me link to send one yourself.
        </Text>
      </VStack>
      <Table
        data={data.messages}
        idKey="id"
        density="compact"
        verticalAlign="top"
        columns={[
          { key: "at", header: "Prepared", renderCell: (m) => <Text type="supporting">{formatDateTimeIST(m.createdAt)}</Text> },
          { key: "to", header: "To", renderCell: (m) => <Text>{formatPhone(m.toPhone)}</Text> },
          {
            key: "body",
            header: "Message",
            renderCell: (m) => (
              <VStack gap={0.5}>
                <Text>{m.body}</Text>
                {m.link ? <Link href={m.link} target="_blank">{m.link}</Link> : null}
              </VStack>
            ),
          },
          {
            key: "status",
            header: "Status",
            renderCell: (m) => (
              <VStack gap={0.5}>
                <Badge variant={m.status === "blocked_no_consent" ? "error" : m.category === "marketing" ? "purple" : "info"} label={m.status === "blocked_no_consent" ? "Blocked: no consent" : `${m.category} · simulated, not sent`} />
                <Text type="supporting" color="secondary">{m.template}</Text>
                {m.waLink ? <Link href={m.waLink} isExternalLink>wa.me</Link> : null}
              </VStack>
            ),
          },
        ]}
      />
    </VStack>
  );
}
