"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Section } from "@astryxdesign/core/Section";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { Divider } from "@astryxdesign/core/Divider";
import {
  CHECKLIST_ITEMS,
  FUEL_LABELS,
  formatDateTimeIST,
  formatINR,
  formatPhone,
  formatQty,
  formatRegNo,
  lineAmount,
  lineGross,
  nextStages,
  STAGE_LABELS,
  summarizeEstimate,
  type CheckResult,
  type FuelLevel,
  type JobStage,
  type LineStatus,
} from "@/domain";
import { api, post, useLive } from "@/lib/client";
import type { getJob, listParts } from "@/server/store";
import { uploadPhotos } from "./CheckInForm";
import { ErrorBanner, LineStatusBadge, StageBadge } from "./common";

type JobData = Awaited<ReturnType<typeof getJob>>;
type PartsData = { parts: Awaited<ReturnType<typeof listParts>> };

const CHECK_LABEL: Record<string, string> = { ok: "OK", attention: "Needs attention", urgent: "Urgent", na: "Not checked" };
const CHECK_VARIANT: Record<string, "success" | "warning" | "error" | "neutral"> = { ok: "success", attention: "warning", urgent: "error", na: "neutral" };

export function JobDetail({ id }: { id: string }) {
  const { data, error, refresh } = useLive<JobData>(`/api/jobs/${id}`, 5000);
  const parts = useLive<PartsData>("/api/parts", 0);
  const [err, setErr] = useState<string>();
  const [partId, setPartId] = useState<string | null>(null);
  const [partQty, setPartQty] = useState<number | null>(1);
  const [labourDesc, setLabourDesc] = useState("");
  const [labourPrice, setLabourPrice] = useState<number | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskMech, setTaskMech] = useState<string | null>(null);
  const [payMode, setPayMode] = useState("cash");
  const [payAmount, setPayAmount] = useState<number | null>(null);
  const [payRef, setPayRef] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [notes, setNotes] = useState<string | null>(null);
  const [closeReason, setCloseReason] = useState("");

  if (!data) return <ErrorBanner error={error} />;
  const { job, vehicle, customer, lines, invoice } = data;
  const desk = data.role !== "mechanic";
  const stage = job.stage as JobStage;
  const closed = stage === "delivered";
  const mechanics = data.team.filter((t) => t.role === "mechanic");
  const summary = summarizeEstimate(lines.map((l) => ({ ...l, status: l.status as LineStatus })));
  const due = invoice ? invoice.grandTotal - invoice.paid : 0;

  const run = async (fn: () => Promise<unknown>) => {
    setErr(undefined);
    try {
      await fn();
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const checklist = job.checklist as Record<string, CheckResult>;

  return (
    <VStack gap={6}>
      <HStack gap={3} hAlign="between" vAlign="start" wrap="wrap">
        <VStack gap={1}>
          <HStack gap={2} vAlign="center">
            <Heading level={1}>{formatRegNo(vehicle.regNo)}</Heading>
            <StageBadge stage={stage} />
          </HStack>
          <Text color="secondary">
            {job.number} · {[vehicle.make, vehicle.model].filter(Boolean).join(" ")} · checked in {formatDateTimeIST(job.createdAt)}
          </Text>
        </VStack>
        <HStack gap={2} wrap="wrap" className="gp-noprint">
          {desk ? <Button label="Print job card" href={`/app/jobs/${job.id}/print`} /> : null}
          {data.statusUrl ? <Button label="Customer status page" href={data.statusUrl} target="_blank" rel="noopener" /> : null}
          {invoice ? <Button label="Bill" href={`/app/jobs/${job.id}/invoice`} /> : null}
        </HStack>
      </HStack>
      <ErrorBanner error={err ?? error} />

      {!closed ? (
        <Section padding={3} variant="muted">
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text weight="semibold">Move to:</Text>
            {nextStages(stage).map((s) => (
              <Button
                key={s}
                label={STAGE_LABELS[s]}
                variant={s === "delivered" || s === "ready" ? "primary" : "secondary"}
                clickAction={() => run(() => post(`/api/jobs/${job.id}/stage`, { to: s }))}
              />
            ))}
          </HStack>
        </Section>
      ) : null}

      <Grid columns={{ minWidth: 300 }} gap={6}>
        <MetadataList title={<Heading level={2}>Customer and vehicle</Heading>}>
          <MetadataListItem label="Customer">
            <Text>
              {customer.name}
              {customer.phone ? ` · ${formatPhone(customer.phone)}` : ""}
            </Text>
          </MetadataListItem>
          {desk ? (
            <MetadataListItem label="Consent">
              <HStack gap={1}>
                <Badge variant={customer.consentService ? "success" : "neutral"} label={customer.consentService ? "Updates: yes" : "Updates: no"} />
                <Badge variant={customer.consentMarketing ? "success" : "neutral"} label={customer.consentMarketing ? "Offers: yes" : "Offers: no"} />
              </HStack>
            </MetadataListItem>
          ) : null}
          <MetadataListItem label="Odometer">
            <Text>{job.odometerKm.toLocaleString("en-IN")} km</Text>
          </MetadataListItem>
          <MetadataListItem label="Fuel level">
            <Text>{FUEL_LABELS[job.fuelLevel as FuelLevel] ?? job.fuelLevel}</Text>
          </MetadataListItem>
          <MetadataListItem label="Avg daily km">
            <Text>{vehicle.avgDailyKm ?? "–"}</Text>
          </MetadataListItem>
          <MetadataListItem label="Promised">
            <Text>{job.promisedAt ? formatDateTimeIST(job.promisedAt) : "Not set"}</Text>
          </MetadataListItem>
        </MetadataList>

        <VStack gap={3}>
          <Heading level={2}>Assignment</Heading>
          <Selector
            label="Bay"
            value={job.bayId ?? "none"}
            isDisabled={!desk || closed}
            onChange={(v) => run(() => post(`/api/jobs/${job.id}/assign`, { bayId: v === "none" ? null : v }))}
            options={[{ value: "none", label: "No bay" }, ...data.bays.map((b) => ({ value: b.id, label: b.name }))]}
          />
          <Selector
            label="Mechanic"
            value={job.mechanicId ?? "none"}
            isDisabled={!desk || closed}
            onChange={(v) => run(() => post(`/api/jobs/${job.id}/assign`, { mechanicId: v === "none" ? null : v }))}
            options={[{ value: "none", label: "Unassigned" }, ...mechanics.map((m) => ({ value: m.id, label: m.name }))]}
          />
        </VStack>
      </Grid>

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Complaints</Heading>
          <List listStyle="disc">
            {(job.complaints as string[]).map((c, i) => (
              <ListItem key={i} label={c} />
            ))}
          </List>
        </VStack>
      </VStack>

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Inspection checklist</Heading>
          <Table
            data={CHECKLIST_ITEMS.map((item) => ({ item, result: checklist[item] ?? "na" }))}
            idKey="item"
            density="compact"
            columns={[
              { key: "item", header: "Item" },
              {
                key: "result",
                header: "Result",
                renderCell: (r) =>
                  closed ? (
                    <Badge variant={CHECK_VARIANT[r.result]} label={CHECK_LABEL[r.result]} />
                  ) : (
                    <Selector
                      label={`Result for ${r.item}`}
                      isLabelHidden
                      size="sm"
                      value={r.result}
                      onChange={(v) => run(() => api(`/api/jobs/${job.id}`, "PATCH", { checklist: { ...checklist, [r.item]: v ?? "na" } }))}
                      options={Object.entries(CHECK_LABEL).map(([value, label]) => ({ value, label }))}
                    />
                  ),
              },
            ]}
          />
          {!closed ? (
            <VStack gap={2}>
              <TextArea label="Workshop notes" value={notes ?? job.notes} onChange={setNotes} rows={2} isOptional />
              <HStack gap={2}>
                <Button label="Save notes" isDisabled={notes === null} clickAction={() => run(async () => { await api(`/api/jobs/${job.id}`, "PATCH", { notes: notes ?? "" }); setNotes(null); })} />
              </HStack>
            </VStack>
          ) : job.notes ? (
            <Text>{job.notes}</Text>
          ) : null}
        </VStack>
      </VStack>

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Photos</Heading>
          {data.photos.length === 0 ? <Text color="secondary">No photos yet.</Text> : null}
          <HStack gap={2} wrap="wrap">
            {data.photos.map((p) => (
              <Thumbnail key={p.id} src={p.url} alt={p.caption || "Inspection photo"} label={p.caption} onClick={() => window.open(p.url, "_blank")} />
            ))}
          </HStack>
          {!closed ? (
            <HStack gap={2} vAlign="end" wrap="wrap">
              <FileInput
                label="Add photos"
                value={photos}
                onChange={(f) => setPhotos(Array.isArray(f) ? f : f ? [f] : [])}
                accept="image/jpeg,image/png,image/webp"
                isMultiple
                maxFiles={8}
                maxSize={5 * 1024 * 1024}
              />
              <Button label="Upload" isDisabled={photos.length === 0} clickAction={() => run(async () => { await uploadPhotos(job.id, photos); setPhotos([]); })} />
            </HStack>
          ) : null}
        </VStack>
      </VStack>

      <VStack gap={0}>
        <VStack gap={3}>
          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
            <Heading level={2}>Estimate</Heading>
            <Text color="secondary">
              Approved {formatINR(summary.totalApproved)} · declined {formatINR(summary.totalDeclined)} · waiting {summary.proposed}
              {summary.draft ? ` · not shared ${summary.draft}` : ""}
            </Text>
          </HStack>
          <Table
            data={lines}
            idKey="id"
            density="compact"
            emptyState={<Text color="secondary">No lines yet. Add parts and labour below.</Text>}
            columns={[
              { key: "description", header: "Item", renderCell: (l) => <Text>{l.description}</Text> },
              { key: "code", header: "HSN/SAC", renderCell: (l) => <Text type="supporting">{l.code}</Text> },
              { key: "qty", header: "Qty", align: "end", renderCell: (l) => <Text hasTabularNumbers>{formatQty(l.qty)}</Text> },
              { key: "unitPrice", header: "Rate", align: "end", renderCell: (l) => <Text hasTabularNumbers>{formatINR(l.unitPrice)}</Text> },
              ...(data.gstRegistered
                ? [{ key: "gst", header: "GST", align: "end" as const, renderCell: (l: (typeof lines)[number]) => <Text hasTabularNumbers>{l.gstRate}%</Text> }]
                : []),
              { key: "total", header: "Total", align: "end", renderCell: (l) => <Text hasTabularNumbers weight="semibold">{formatINR(lineGross(l))}</Text> },
              ...(desk
                ? [
                    {
                      key: "margin",
                      header: "Margin",
                      align: "end" as const,
                      renderCell: (l: (typeof lines)[number]) =>
                        l.kind === "part" && l.unitCost !== undefined ? <Text type="supporting">{formatINR(lineAmount(l.unitPrice - l.unitCost, l.qty))}</Text> : null,
                    },
                  ]
                : []),
              { key: "status", header: "Customer", renderCell: (l) => <LineStatusBadge status={l.status} /> },
              {
                key: "remove",
                header: "",
                renderCell: (l) =>
                  desk && !invoice && l.status !== "approved" ? (
                    <Button size="sm" variant="ghost" label="Remove" clickAction={() => run(() => api(`/api/jobs/${job.id}/lines/${l.id}`, "DELETE"))} />
                  ) : null,
              },
            ]}
          />
          {desk && !invoice && !closed ? (
            <VStack gap={3}>
              <Grid columns={{ minWidth: 200 }} gap={3}>
                <Selector
                  label="Part from stock"
                  hasSearch
                  value={partId ?? undefined}
                  onChange={setPartId}
                  placeholder="Choose a part"
                  options={(parts.data?.parts ?? []).map((p) => ({
                    value: p.id,
                    label: `${p.brand} ${p.name}`,
                    description: `${formatINR(p.sellPrice)} · ${formatQty(p.stock)} ${p.unit} in stock`,
                  }))}
                />
                <NumberInput label="Quantity" value={partQty} onChange={setPartQty} min={0.01} step={0.5} />
              </Grid>
              <HStack gap={2}>
                <Button
                  label="Add part"
                  isDisabled={!partId || !partQty}
                  clickAction={() => run(async () => { await post(`/api/jobs/${job.id}/lines`, { kind: "part", partId, qty: partQty }); setPartId(null); setPartQty(1); })}
                />
              </HStack>
              <Grid columns={{ minWidth: 200 }} gap={3}>
                <TextInput label="Labour description" value={labourDesc} onChange={setLabourDesc} placeholder="Brake service" />
                <NumberInput label="Labour charge" units="₹" value={labourPrice} onChange={setLabourPrice} min={0} />
              </Grid>
              <HStack gap={2} wrap="wrap">
                <Button
                  label="Add labour"
                  isDisabled={!labourDesc || labourPrice === null}
                  clickAction={() => run(async () => { await post(`/api/jobs/${job.id}/lines`, { kind: "labour", description: labourDesc, unitPrice: labourPrice, qty: 1 }); setLabourDesc(""); setLabourPrice(null); })}
                />
                <Button
                  label={summary.draft || !summary.proposed || !job.estimateSentAt ? `Share estimate with customer${summary.draft ? ` (${summary.draft} new)` : ""}` : "Share estimate again"}
                  variant="primary"
                  isDisabled={summary.draft + summary.proposed === 0}
                  clickAction={() => run(() => post(`/api/jobs/${job.id}/estimate`))}
                />
              </HStack>
              <Text type="supporting" color="secondary">
                The customer sees only lines you shared, and approves or declines each one on the status page. Sharing also prepares a WhatsApp message (simulated, not sent).
                {job.estimateSentAt ? ` Last shared ${formatDateTimeIST(job.estimateSentAt)}.` : ""}
              </Text>
            </VStack>
          ) : null}
        </VStack>
      </VStack>

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Mechanic tasks</Heading>
          <List hasDividers>
            {data.tasks.map((t) => (
              <ListItem
                key={t.id}
                label={t.title}
                description={`${data.team.find((m) => m.id === t.mechanicId)?.name ?? ""} · ${t.status === "done" ? "Done" : t.status === "doing" ? "In progress" : "To do"}`}
                endContent={
                  t.status !== "done" ? (
                    <Button
                      size="sm"
                      label={t.status === "doing" ? "Mark done" : "Start"}
                      clickAction={() => run(() => post(`/api/tasks/${t.id}`, { status: t.status === "doing" ? "done" : "doing" }))}
                    />
                  ) : (
                    <Badge variant="success" label="Done" />
                  )
                }
              />
            ))}
          </List>
          {data.tasks.length === 0 ? <Text color="secondary">No tasks.</Text> : null}
          {desk && !closed ? (
            <Grid columns={{ minWidth: 200 }} gap={3}>
              <TextInput label="New task" value={taskTitle} onChange={setTaskTitle} placeholder="Replace front brake pads" />
              <Selector label="Mechanic" value={taskMech ?? undefined} onChange={setTaskMech} placeholder="Choose" options={mechanics.map((m) => ({ value: m.id, label: m.name }))} />
              <Button
                label="Add task"
                isDisabled={!taskTitle || !taskMech}
                clickAction={() => run(async () => { await post(`/api/jobs/${job.id}/tasks`, { title: taskTitle, mechanicId: taskMech }); setTaskTitle(""); })}
              />
            </Grid>
          ) : null}
        </VStack>
      </VStack>

      {desk ? (
        <VStack gap={0}>
          <VStack gap={3}>
            <Heading level={2}>Bill and payment</Heading>
            {!invoice && closed ? (
              <Text color="secondary">Handed over without a bill.</Text>
            ) : !invoice && summary.approved === 0 ? (
              <VStack gap={2}>
                <Text color="secondary">
                  Nothing is approved, so there is nothing to bill yet. If the customer takes the vehicle without work, write the reason and hand it over. This closes the job card.
                </Text>
                <TextInput label="Reason" value={closeReason} onChange={setCloseReason} placeholder="Customer declined all work" />
                <HStack gap={2}>
                  <Button
                    label="Hand over without a bill"
                    isDisabled={!closeReason.trim()}
                    clickAction={() => run(async () => { await post(`/api/jobs/${job.id}/close`, { reason: closeReason }); setCloseReason(""); })}
                  />
                </HStack>
              </VStack>
            ) : !invoice ? (
              <VStack gap={2}>
                <Text color="secondary">
                  {summary.allDecided
                    ? `Ready to bill ${summary.approved} approved line(s). Part stock is deducted when the bill is created.`
                    : "Create the bill once every line is shared and the customer has decided on it."}
                  {data.gstRegistered ? "" : " No GST is added, because no GSTIN is saved in Settings."}
                </Text>
                <HStack gap={2}>
                  <Button label={data.gstRegistered ? "Create tax invoice" : "Create bill"} variant="primary" isDisabled={!summary.allDecided} clickAction={() => run(() => post(`/api/jobs/${job.id}/invoice`))} />
                </HStack>
              </VStack>
            ) : (
              <VStack gap={3}>
                <MetadataList columns="multi">
                  <MetadataListItem label="Bill">
                    <Link href={`/app/jobs/${job.id}/invoice`}>{invoice.number}</Link>
                  </MetadataListItem>
                  <MetadataListItem label="Total">
                    <Text weight="semibold">{formatINR(invoice.grandTotal)}</Text>
                  </MetadataListItem>
                  <MetadataListItem label="Paid">
                    <Text>{formatINR(invoice.paid)}</Text>
                  </MetadataListItem>
                  <MetadataListItem label="Balance">
                    <Text>{formatINR(due)}</Text>
                  </MetadataListItem>
                </MetadataList>
                <List hasDividers>
                  {data.payments.map((p) => (
                    <ListItem key={p.id} label={`${formatINR(p.amount)} by ${p.mode.toUpperCase()}`} description={`${formatDateTimeIST(new Date(p.createdAt))}${p.reference ? ` · ${p.reference}` : ""}`} />
                  ))}
                </List>
                {due > 0 ? (
                  <VStack gap={2}>
                    <SegmentedControl label="Payment mode" value={payMode} onChange={setPayMode}>
                      <SegmentedControlItem value="cash" label="Cash" />
                      <SegmentedControlItem value="upi" label="UPI" />
                      <SegmentedControlItem value="card" label="Card" />
                    </SegmentedControl>
                    <Grid columns={{ minWidth: 200 }} gap={3}>
                      <NumberInput label="Amount" units="₹" value={payAmount ?? due / 100} onChange={setPayAmount} min={0} />
                      <TextInput label="Reference" value={payRef} onChange={setPayRef} placeholder="UPI ref no. (optional)" isOptional />
                    </Grid>
                    <HStack gap={2}>
                      <Button
                        label="Record payment"
                        variant="primary"
                        clickAction={() => run(async () => { await post(`/api/invoices/${invoice.id}/payments`, { mode: payMode, amount: payAmount ?? due / 100, reference: payRef || undefined }); setPayAmount(null); setPayRef(""); })}
                      />
                    </HStack>
                    <Text type="supporting" color="secondary">
                      UPI payments are confirmed by staff here after checking the UPI app. No gateway is connected in this MVP.
                    </Text>
                  </VStack>
                ) : (
                  <Badge variant="success" label={invoice.grandTotal === 0 ? "Nothing to pay" : "Paid in full"} />
                )}
              </VStack>
            )}
          </VStack>
        </VStack>
      ) : null}

      {desk ? (
        <VStack gap={0}>
          <VStack gap={2}>
            <Divider />
            <Heading level={2}>Messages prepared for the customer (simulated, not sent)</Heading>
            <List hasDividers density="compact">
              {data.messages.map((m) => (
                <ListItem
                  key={m.id}
                  label={m.body}
                  description={`${m.template} · ${formatDateTimeIST(new Date(m.createdAt))}${m.status === "blocked_no_consent" ? " · blocked: no consent" : ""}`}
                />
              ))}
            </List>
          </VStack>
        </VStack>
      ) : null}
    </VStack>
  );
}
