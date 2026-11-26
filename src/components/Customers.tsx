"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { formatPhone, formatRegNo } from "@/domain";
import { useLive } from "@/lib/client";
import type { listCustomers } from "@/server/store";
import { ErrorBanner } from "./common";

export function Customers() {
  const { data, error } = useLive<{ customers: Awaited<ReturnType<typeof listCustomers>> }>("/api/customers", 15000);
  if (!data) return <ErrorBanner error={error} />;
  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Heading level={1}>Customers</Heading>
        <Text color="secondary">Keyed by mobile number. Consent is recorded per purpose with notice version and channel.</Text>
      </VStack>
      <Table
        data={data.customers}
        idKey="id"
        density="compact"
        columns={[
          { key: "name", header: "Name", renderCell: (c) => <Text weight="semibold">{c.name}</Text> },
          { key: "phone", header: "Mobile", renderCell: (c) => <Text>{formatPhone(c.phone)}</Text> },
          { key: "vehicles", header: "Vehicles", renderCell: (c) => <Text>{c.vehicles.map((v) => `${formatRegNo(v.regNo)} ${v.model}`).join(", ")}</Text> },
          {
            key: "consent",
            header: "Consent",
            renderCell: (c) => (
              <HStack gap={1} wrap="wrap">
                <Badge variant={c.consentService ? "success" : "neutral"} label={c.consentService ? "Updates" : "No updates"} />
                <Badge variant={c.consentMarketing ? "success" : "neutral"} label={c.consentMarketing ? "Offers" : "No offers"} />
              </HStack>
            ),
          },
        ]}
      />
    </VStack>
  );
}
