"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDateIST, formatDateTimeIST, formatPhone, formatRegNo } from "@/domain";
import { post, useLive } from "@/lib/client";
import type { listBookings, listDue } from "@/server/store";
import { ErrorBanner } from "./common";

type Data = { due: Awaited<ReturnType<typeof listDue>>; bookings: Awaited<ReturnType<typeof listBookings>> };

export const DUE_BADGE: Record<string, { variant: "error" | "warning" | "info" | "neutral"; label: string }> = {
  overdue: { variant: "error", label: "Overdue" },
  due_now: { variant: "warning", label: "Due in 3 days" },
  due_soon: { variant: "info", label: "Due in 15 days" },
  later: { variant: "neutral", label: "Later" },
};

export function Reminders() {
  const { data, error, refresh } = useLive<Data>("/api/reminders", 10000);
  const [err, setErr] = useState<string>();
  const [result, setResult] = useState<string>();
  if (!data) return <ErrorBanner error={error} />;

  const run = async (fn: () => Promise<unknown>) => {
    setErr(undefined);
    try {
      await fn();
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <VStack gap={6}>
      <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Service-due reminders</Heading>
          <Text color="secondary">
            Next service is due by date or km, whichever comes first, using each vehicle&apos;s average daily km. Press the button to prepare the reminders that are due: 15 days before, 3 days before, and once when overdue. WhatsApp is simulated, so nothing is sent.
          </Text>
        </VStack>
        <Button
          label="Prepare due reminders"
          variant="primary"
          clickAction={() =>
            run(async () => {
              const r = await post<{ sent: number; blocked: number }>("/api/reminders");
              setResult(`${r.sent} reminder(s) prepared in the outbox (simulated, not sent). ${r.blocked} blocked: no service-updates consent.`);
            })
          }
        />
      </HStack>
      <ErrorBanner error={err ?? error} />
      {result ? <Banner status="success" title={result} isDismissable onDismiss={() => setResult(undefined)} /> : null}
      <Table
        data={data.due}
        idKey="id"
        density="compact"
        columns={[
          { key: "vehicle", header: "Vehicle", renderCell: (d) => <VStack gap={0.5}><Text weight="semibold">{formatRegNo(d.regNo)}</Text><Text type="supporting" color="secondary">{[d.make, d.model].filter(Boolean).join(" ")}</Text></VStack> },
          { key: "customer", header: "Customer", renderCell: (d) => <VStack gap={0.5}><Text>{d.customerName}</Text><Text type="supporting" color="secondary">{formatPhone(d.phone)}</Text></VStack> },
          { key: "due", header: "Due", renderCell: (d) => <VStack gap={0.5}><Text>{formatDateIST(d.dueAt)}</Text><Text type="supporting" color="secondary">or {d.dueKm.toLocaleString("en-IN")} km · by {d.basis}</Text></VStack> },
          { key: "km", header: "Est. km now", align: "end", renderCell: (d) => <Text hasTabularNumbers>{d.projectedKm?.toLocaleString("en-IN") ?? "–"}</Text> },
          { key: "state", header: "State", renderCell: (d) => (d.status === "booked" ? <Badge variant="success" label="Booked" /> : <Badge variant={DUE_BADGE[d.state].variant} label={DUE_BADGE[d.state].label} />) },
          { key: "sent", header: "Prepared", renderCell: (d) => <Text type="supporting">{d.remindersSent.join(", ") || "none"}{d.consentService ? "" : " · no consent"}</Text> },
        ]}
      />
      <VStack gap={2}>
        <Heading level={2}>Booking requests</Heading>
        <Text color="secondary">From the counter QR, reminder links and offers.</Text>
        <Table
          data={data.bookings}
          idKey="id"
          density="compact"
          emptyState={<Text color="secondary">No bookings yet.</Text>}
          columns={[
            { key: "when", header: "Requested", renderCell: (b) => <Text type="supporting">{formatDateTimeIST(new Date(b.createdAt))}</Text> },
            { key: "who", header: "Customer", renderCell: (b) => <VStack gap={0.5}><Text>{b.customerName}</Text><Text type="supporting" color="secondary">{formatPhone(b.phone)}</Text></VStack> },
            { key: "reg", header: "Vehicle", renderCell: (b) => <Text>{formatRegNo(b.regNo)}</Text> },
            { key: "date", header: "Date", renderCell: (b) => <Text>{b.preferredDate}</Text> },
            { key: "source", header: "Source", renderCell: (b) => <Badge variant="neutral" label={b.source.startsWith("offer") ? "Offer" : b.source === "reminder" ? "Reminder" : "QR"} /> },
            { key: "status", header: "Status", renderCell: (b) => <Badge variant={b.status === "confirmed" ? "success" : b.status === "cancelled" ? "error" : "warning"} label={b.status} /> },
            {
              key: "actions",
              header: "",
              renderCell: (b) =>
                b.status === "new" ? (
                  <HStack gap={1}>
                    <Button size="sm" label="Confirm" clickAction={() => run(() => post(`/api/bookings/${b.id}`, { status: "confirmed" }))} />
                    <Button size="sm" variant="ghost" label="Cancel" clickAction={() => run(() => post(`/api/bookings/${b.id}`, { status: "cancelled" }))} />
                  </HStack>
                ) : b.status === "confirmed" ? (
                  <Button size="sm" label="Check in" href={`/app/check-in?reg=${b.regNo}`} />
                ) : null,
            },
          ]}
        />
      </VStack>
    </VStack>
  );
}
