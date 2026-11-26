import { and, asc, eq, ne } from "drizzle-orm";
import type { Metadata } from "next";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { PrintButton } from "@/components/PrintButton";
import { formatRegNo } from "@/domain";
import { jobCards, orgs, vehicles } from "@/server/db/schema";
import { qrDataUri } from "@/server/qr";
import { pageStaff } from "@/server/session-page";
import { bookingLink, statusLink } from "@/server/store";

export const metadata: Metadata = { title: "QR sheet" };

export default async function QrSheet() {
  const { db, ctx } = await pageStaff(["owner"]);
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const counter = bookingLink(org.slug);
  const jobs = await db
    .select({ token: jobCards.token, number: jobCards.number, regNo: vehicles.regNo })
    .from(jobCards)
    .innerJoin(vehicles, eq(vehicles.id, jobCards.vehicleId))
    .where(and(eq(jobCards.orgId, ctx.orgId), ne(jobCards.stage, "delivered")))
    .orderBy(asc(jobCards.createdAt));
  const counterQr = await qrDataUri(counter);
  const jobQrs = await Promise.all(jobs.map(async (j) => ({ ...j, qr: await qrDataUri(statusLink(j.token)) })));
  return (
    <VStack gap={6}>
      <HStack gap={3} hAlign="between" vAlign="center" className="gp-noprint">
        <Heading level={1}>Printable QR sheet</Heading>
        <PrintButton label="Print QR sheet" />
      </HStack>
      <Card padding={6} maxWidth={420}>
        <VStack gap={2} hAlign="center">
          <Heading level={2}>{org.name}</Heading>
          <img src={counterQr} alt="Counter QR code for booking a service" width={240} height={240} />
          <Text weight="semibold">Scan to book your next service</Text>
          <Text type="supporting" color="secondary">No app needed. {counter}</Text>
        </VStack>
      </Card>
      <VStack gap={3}>
        <Heading level={2}>Job card stickers (open jobs)</Heading>
        <Grid columns={{ minWidth: 200 }} gap={3}>
          {jobQrs.map((j) => (
            <Card key={j.token} padding={3}>
              <VStack gap={1} hAlign="center">
                <img src={j.qr} alt={`Status QR for ${j.regNo}`} width={140} height={140} />
                <Text weight="semibold">{formatRegNo(j.regNo)}</Text>
                <Text type="supporting">{j.number} · scan for live status</Text>
              </VStack>
            </Card>
          ))}
        </Grid>
      </VStack>
    </VStack>
  );
}
