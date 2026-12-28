import { and, eq } from "drizzle-orm";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Divider } from "@astryxdesign/core/Divider";
import { getDb } from "@/server/db/client";
import { jobCards, orgs } from "@/server/db/schema";
import { DEMO } from "@/server/seed";

export const dynamic = "force-dynamic";

const FEATURES = [
  { title: "Digital job card", body: "Reg no., odometer, fuel, complaints, a 10-point inspection checklist and photos, in under two minutes at the car." },
  { title: "QR live status", body: "A QR on the job card opens a live page: checked in, inspection, waiting approval, in repair, washing, ready." },
  { title: "Line-by-line approval", body: "The customer approves or declines each part and labour line on a web page you share as a link. The approval is for the exact amount on the screen. No more “I never asked for that”." },
  { title: "Bill and UPI", body: "With a GSTIN: a tax invoice with HSN, SAC 998714 and the CGST/SGST split. Without one: a plain bill with no GST. Pay by UPI link or cash." },
  { title: "Parts stock", body: "Purchase entries, reorder alerts and part-wise margin. Stock is deducted when the job is invoiced." },
  { title: "Bay board and mechanic tasks", body: "Assign bays and mechanics; mechanics see only their jobs and tick tasks off." },
  { title: "Service-due reminders", body: "Next service by date or km, whichever comes first, from each vehicle’s average daily km. Bikes get a shorter interval than cars. Reminder messages are prepared for customers who agreed." },
  { title: "Owner dashboard", body: "Jobs by stage, revenue, average repair order, parts margin, collections and the due-for-service list." },
];

export default async function Home() {
  const db = await getDb();
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, DEMO.slug));
  const [approvalJob] = org
    ? await db.select({ token: jobCards.token }).from(jobCards).where(and(eq(jobCards.orgId, org.id), eq(jobCards.stage, "awaiting_approval"))).limit(1)
    : [];

  return (
    <Layout
      height="auto"
      contentWidth={1080}
      content={
        <LayoutContent role="main" padding={6} isScrollable={false}>
          <VStack gap={10}>
            <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
              <Heading level={2}>GaragePilot</Heading>
              <HStack gap={2}>
                <Button label="Sign in" variant="ghost" href="/login" />
                <Button label="Try the demo" variant="primary" href="/login" />
              </HStack>
            </HStack>

            <VStack gap={5} hAlign="center">
              <Badge variant="info" label="For car and bike garages, car wash and detailing studios in India" />
              <Heading level={1} type="display-2" justify="center" textWrap="balance">
                Digital job cards, line-by-line approvals and service reminders that bring cars back
              </Heading>
              <Text type="large" color="secondary" justify="center" textWrap="balance">
                Check a vehicle in, share the estimate as a link, let the customer approve line by line, bill with or without GST, and see who is due for the next service.
              </Text>
              <HStack gap={3} wrap="wrap" hAlign="center">
                <Button label="Try the demo" variant="primary" size="lg" href="/login" />
                {approvalJob ? <Button label="See a customer status page" size="lg" href={`/j/${approvalJob.token}`} /> : null}
                <Button label="Counter booking page" size="lg" variant="ghost" href={`/b/${DEMO.slug}`} />
              </HStack>
              <Text type="supporting" color="secondary" justify="center">
                The demo uses a fictional garage with sample Pune data. WhatsApp messages are simulated, not sent, and no payment gateway is connected.
              </Text>
            </VStack>

            <VStack gap={0}>
              <VStack gap={4}>
                <Heading level={2}>What it does</Heading>
                <Grid columns={{ minWidth: 240 }} gap={4}>
                  {FEATURES.map((f) => (
                    <Card key={f.title} padding={4}>
                      <VStack gap={2}>
                        <Heading level={3}>{f.title}</Heading>
                        <Text color="secondary">{f.body}</Text>
                      </VStack>
                    </Card>
                  ))}
                </Grid>
              </VStack>
            </VStack>

            <VStack gap={0}>
              <VStack gap={3}>
                <Heading level={2}>Try the demo in five minutes</Heading>
                <List listStyle="decimal">
                  <ListItem label="Sign in as the service advisor (Imran). The OTP is shown on screen because it is a demo." />
                  <ListItem label="Check in a vehicle, add parts and labour, and share the estimate. A message is prepared in the outbox (simulated, not sent)." />
                  <ListItem label="Open the customer link (or scan the job card QR) and approve or decline each line on your phone." />
                  <ListItem label="Move the job through repair, create the bill, record cash or UPI, and deliver." />
                  <ListItem label="Sign in as the owner (Sandeep) to see revenue, parts margin and who is due for service, and prepare reminders." />
                </List>
              </VStack>
            </VStack>

            <VStack gap={0}>
              <VStack gap={3}>
                <Heading level={2}>Pricing (planned)</Heading>
                <Table density="compact">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Plan</TableHeaderCell>
                      <TableHeaderCell>Per month, billed yearly</TableHeaderCell>
                      <TableHeaderCell>Fit</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell><Text weight="semibold">Bay</Text></TableCell>
                      <TableCell><Text>₹999 (₹9,999/yr)</Text></TableCell>
                      <TableCell><Text>Single garage, up to 150 job cards a month</Text></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell><Text weight="semibold">Workshop</Text></TableCell>
                      <TableCell><Text>₹1,999 (₹19,999/yr)</Text></TableCell>
                      <TableCell><Text>Up to 500 job cards, inventory, subscriptions</Text></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell><Text weight="semibold">Pro</Text></TableCell>
                      <TableCell><Text>₹3,999 (₹39,999/yr)</Text></TableCell>
                      <TableCell><Text>Multi-location, unlimited job cards, Tally export</Text></TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </VStack>
            </VStack>

            <Divider />
            <VStack gap={2}>
              <Text color="secondary">
                GaragePilot is a CraftLayer product, in MVP with demo data. Questions: <Link href="mailto:garagepilot@craftlayer.store">garagepilot@craftlayer.store</Link>. General:{" "}
                <Link href="mailto:hello@craftlayer.store">hello@craftlayer.store</Link>. Commercial licences: <Link href="mailto:licensing@craftlayer.store">licensing@craftlayer.store</Link>.
              </Text>
              <Text type="supporting" color="secondary">
                <Link href="https://craftlayer.store">craftlayer.store</Link> · Source-available under PolyForm Noncommercial 1.0.0.
              </Text>
            </VStack>
          </VStack>
        </LayoutContent>
      }
    />
  );
}
