import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { PrintButton } from "@/components/PrintButton";
import { CHECKLIST_ITEMS, FUEL_LABELS, formatDateTimeIST, formatPhone, formatRegNo, type FuelLevel } from "@/domain";
import { customers, jobCards, orgs, vehicles } from "@/server/db/schema";
import { qrDataUri } from "@/server/qr";
import { pageStaff } from "@/server/session-page";
import { statusLink } from "@/server/store";

export const metadata: Metadata = { title: "Print job card" };

const LABEL: Record<string, string> = { ok: "OK", attention: "Needs attention", urgent: "Urgent", na: "Not checked" };

export default async function PrintJobCard({ params }: { params: Promise<{ id: string }> }) {
  const { db, ctx } = await pageStaff(["owner", "advisor"]); // shows the phone number and the customer link
  const [job] = await db.select().from(jobCards).where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, (await params).id)));
  if (!job) notFound();
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, job.vehicleId));
  const [c] = await db.select().from(customers).where(eq(customers.id, job.customerId));
  const url = statusLink(job.token);
  const qr = await qrDataUri(url);
  const checklist = job.checklist as Record<string, string>;
  return (
    <VStack gap={5} maxWidth={760}>
      <HStack gap={2} className="gp-noprint">
        <PrintButton label="Print job card" />
      </HStack>
      <HStack gap={6} hAlign="between" vAlign="start" wrap="wrap">
        <VStack gap={1}>
          <Text color="secondary">{org.name}</Text>
          <Heading level={1}>Job card {job.number}</Heading>
          <Heading level={2}>{formatRegNo(v.regNo)}</Heading>
          <Text>{[v.make, v.model].filter(Boolean).join(" ")}</Text>
        </VStack>
        <VStack gap={1} hAlign="center">
          <img src={qr} alt={`QR code for live status of ${v.regNo}`} width={168} height={168} />
          <Text type="supporting">Scan for live status and estimate approval</Text>
        </VStack>
      </HStack>
      <MetadataList columns="multi">
        <MetadataListItem label="Customer">
          <Text>
            {c.name}, {formatPhone(c.phone)}
          </Text>
        </MetadataListItem>
        <MetadataListItem label="Checked in">
          <Text>{formatDateTimeIST(job.createdAt)}</Text>
        </MetadataListItem>
        <MetadataListItem label="Odometer">
          <Text>{job.odometerKm.toLocaleString("en-IN")} km</Text>
        </MetadataListItem>
        <MetadataListItem label="Fuel">
          <Text>{FUEL_LABELS[job.fuelLevel as FuelLevel] ?? job.fuelLevel}</Text>
        </MetadataListItem>
      </MetadataList>
      <VStack gap={2}>
        <Heading level={3}>Complaints</Heading>
        <List listStyle="decimal">
          {(job.complaints as string[]).map((x, i) => (
            <ListItem key={i} label={x} />
          ))}
        </List>
      </VStack>
      <VStack gap={2}>
        <Heading level={3}>Inspection</Heading>
        <MetadataList columns={2}>
          {CHECKLIST_ITEMS.map((i) => (
            <MetadataListItem key={i} label={i}>
              <Text>{LABEL[checklist[i] ?? "na"]}</Text>
            </MetadataListItem>
          ))}
        </MetadataList>
      </VStack>
      <Text type="supporting" color="secondary">
        Customer signature: ______________________ Advisor: ______________________
      </Text>
    </VStack>
  );
}
