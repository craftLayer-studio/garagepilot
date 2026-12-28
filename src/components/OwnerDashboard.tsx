"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDateIST, formatINR, formatPhone, formatQty, formatRegNo, JOB_STAGES, STAGE_LABELS } from "@/domain";
import { post, useLive } from "@/lib/client";
import type { getDashboard } from "@/server/store";
import { ErrorBanner, StageBadge } from "./common";
import { DUE_BADGE } from "./Reminders";

type Dash = Awaited<ReturnType<typeof getDashboard>>;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card padding={4}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Text type="display-3" hasTabularNumbers>
          {value}
        </Text>
        {note ? (
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

export function OwnerDashboard({ isDemo }: { isDemo: boolean }) {
  const { data, error, refresh } = useLive<Dash>("/api/owner/dashboard", 8000);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<string>();
  const [err, setErr] = useState<string>();
  if (!data) return <ErrorBanner error={error} />;
  const m = data.month;
  const f = data.followUps;

  return (
    <VStack gap={6}>
      <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Owner dashboard</Heading>
          <Text color="secondary">This month, in IST. Revenue is the billed value, including any GST.</Text>
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button label="Settings" href="/owner/settings" />
          <Button label="QR sheet" href="/owner/qr" />
          {isDemo ? (
            <Button
              label="Reset demo data"
              variant="ghost"
              clickAction={async () => {
                if (!window.confirm("Reset all demo data? You will be signed out.")) return;
                await post("/api/demo/reset");
                window.location.href = "/login";
              }}
            />
          ) : null}
        </HStack>
      </HStack>
      <ErrorBanner error={err ?? error} />

      <Grid columns={{ minWidth: 180 }} gap={3}>
        <Stat label="Revenue this month" value={formatINR(m.revenue)} note={`${m.invoiceCount} invoices · today ${formatINR(data.today.revenue)}`} />
        <Stat label="Average repair order" value={formatINR(Math.round(m.averageOrderValue / 100) * 100)} />
        <Stat label="Parts margin" value={formatINR(m.partsMargin)} note={`${m.partsMarginPct}% on ${formatINR(m.partsRevenue)} parts`} />
        <Stat label="Labour billed" value={formatINR(m.labourRevenue)} note="before any GST" />
        <Stat label="Collected" value={formatINR(m.collected)} note={`Outstanding ${formatINR(m.outstanding)}`} />
        <Stat label="Open jobs" value={String(m.openJobs)} />
      </Grid>

      <Grid columns={{ minWidth: 300 }} gap={6}>
        <VStack gap={2}>
          <Heading level={2}>Jobs by stage</Heading>
          <List hasDividers density="compact">
            {JOB_STAGES.map((s) => (
              <ListItem key={s} label={STAGE_LABELS[s]} startContent={<StageBadge stage={s} />} endContent={<Text hasTabularNumbers weight="semibold">{m.jobsByStage[s]}</Text>} />
            ))}
          </List>
        </VStack>
        <VStack gap={2}>
          <Heading level={2}>Payments by mode</Heading>
          <List hasDividers density="compact">
            {data.paymentsByMode.map((p) => (
              <ListItem key={p.mode} label={p.mode.toUpperCase()} endContent={<Text hasTabularNumbers>{formatINR(p.amount)}</Text>} />
            ))}
          </List>
          <Heading level={2}>Low stock</Heading>
          {data.lowStock.length === 0 ? <Text color="secondary">All parts above reorder level.</Text> : null}
          <List hasDividers density="compact">
            {data.lowStock.map((p) => (
              <ListItem key={p.id} label={p.name} endContent={<Badge variant="warning" label={`${formatQty(p.stock)} ${p.unit} left`} />} />
            ))}
          </List>
        </VStack>
      </Grid>

      <VStack gap={2}>
        <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
          <Heading level={2}>Due for service</Heading>
          <Button label="Open reminders" href="/app/reminders" size="sm" />
        </HStack>
        <Text color="secondary">
          {data.due.length} vehicle(s) due within 15 days or overdue, of {data.dueTotal} tracked.
        </Text>
        <Table
          data={data.due}
          idKey="id"
          density="compact"
          emptyState={<Text color="secondary">Nothing due in the next 15 days.</Text>}
          columns={[
            { key: "reg", header: "Vehicle", renderCell: (d) => <Text weight="semibold">{formatRegNo(d.regNo)}</Text> },
            { key: "cust", header: "Customer", renderCell: (d) => <Text>{d.customerName} · {formatPhone(d.phone)}</Text> },
            { key: "due", header: "Due", renderCell: (d) => <Text>{formatDateIST(d.dueAt)} or {d.dueKm.toLocaleString("en-IN")} km</Text> },
            { key: "state", header: "", renderCell: (d) => (d.status === "booked" ? <Badge variant="success" label="Booked" /> : <Badge variant={DUE_BADGE[d.state].variant} label={DUE_BADGE[d.state].label} />) },
          ]}
        />
      </VStack>

      <Grid columns={{ minWidth: 320 }} gap={6}>
        <VStack gap={2}>
          <Heading level={2}>Follow-up results</Heading>
          <List hasDividers density="compact">
            <ListItem label="Service reminders prepared this month" endContent={<Text hasTabularNumbers>{f.remindersSent}</Text>} />
            <ListItem label="Reminders blocked (no consent)" endContent={<Text hasTabularNumbers>{f.remindersBlocked}</Text>} />
            <ListItem label="Bookings from reminders" endContent={<Text hasTabularNumbers weight="semibold">{f.bookingsFromReminders}</Text>} />
            <ListItem label="Bookings from counter QR" endContent={<Text hasTabularNumbers>{f.bookingsFromQr}</Text>} />
            <ListItem label="Bookings from offers" endContent={<Text hasTabularNumbers>{f.bookingsFromOffers}</Text>} />
            <ListItem label="Messages logged this month" endContent={<Text hasTabularNumbers>{data.messagesThisMonth}</Text>} />
          </List>
          {f.campaigns.length ? (
            <Table
              data={f.campaigns}
              idKey="id"
              density="compact"
              columns={[
                { key: "title", header: "Offer", renderCell: (c) => <Text>{c.title}</Text> },
                { key: "sent", header: "Prepared", align: "end", renderCell: (c) => <Text hasTabularNumbers>{c.sent}</Text> },
                { key: "skipped", header: "Not opted in", align: "end", renderCell: (c) => <Text hasTabularNumbers>{c.skipped}</Text> },
                { key: "bookings", header: "Bookings", align: "end", renderCell: (c) => <Text hasTabularNumbers>{c.bookings}</Text> },
              ]}
            />
          ) : null}
        </VStack>
        <Section padding={4}>
          <VStack gap={3}>
            <Heading level={2}>Prepare an offer</Heading>
            <Text type="supporting" color="secondary">
              Prepares a message for customers who opted in to offers only. Messages are simulated, not sent.
            </Text>
            {msg ? <Banner status="success" title={msg} isDismissable onDismiss={() => setMsg(undefined)} /> : null}
            <TextInput label="Title" value={title} onChange={setTitle} placeholder="Monsoon check-up at ₹499" />
            <TextArea label="Message" value={body} onChange={setBody} rows={2} placeholder="Free 20-point inspection with any service this month." />
            <HStack gap={2}>
              <Button
                label="Prepare offer"
                variant="primary"
                isDisabled={!title || !body}
                clickAction={async () => {
                  setErr(undefined);
                  try {
                    const r = await post<{ sent: number; skipped: number }>("/api/campaigns", { title, body });
                    setMsg(`Prepared for ${r.sent} opted-in customer(s), simulated, not sent. ${r.skipped} not opted in.`);
                    setTitle("");
                    setBody("");
                    refresh();
                  } catch (e) {
                    setErr((e as Error).message);
                  }
                }}
              />
            </HStack>
          </VStack>
        </Section>
      </Grid>
    </VStack>
  );
}
