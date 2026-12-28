"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Text } from "@astryxdesign/core/Text";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { Divider } from "@astryxdesign/core/Divider";
import { CONSENT_TEXT, CUSTOMER_STAGES, formatDateTimeIST, formatINR, formatQty, formatRegNo, PAYMENT_STATE_LABELS, STAGE_LABELS, type JobStage } from "@/domain";
import { post, useLive } from "@/lib/client";
import type { getPublicJob } from "@/server/store";
import { DemoBadge, ErrorBanner, LineStatusBadge } from "./common";

type PublicJob = Awaited<ReturnType<typeof getPublicJob>>;

/** What this page shows for a line. The server refuses the decision when the line is different by now. */
const seen = ({ description, qty, gstRate, total }: PublicJob["lines"][number]) => ({ description, qty, gstRate, total });

export function StatusPage({ token }: { token: string }) {
  const { data, error, refresh, status } = useLive<PublicJob>(`/api/public/jobs/${token}`, 5000);
  const [err, setErr] = useState<string>();
  const [saved, setSaved] = useState<string>();

  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    setErr(undefined);
    try {
      await fn();
      if (msg) setSaved(msg);
      refresh();
    } catch (e) {
      setErr((e as Error).message);
      refresh(); // the server refuses a decision on an old amount: load the current list at once
    }
  };

  const body = !data ? (
    status === 404 ? (
      <Banner status="error" title="This job card link is not valid." description="Please check the link the garage gave you." />
    ) : (
      <ErrorBanner error={error} />
    )
  ) : (
    (() => {
      const stage = data.job.stage as JobStage;
      const active = CUSTOMER_STAGES.indexOf(stage);
      const due = data.invoice ? data.invoice.grandTotal - data.invoice.paid : 0;
      const waiting = data.lines.filter((l) => l.status === "proposed").length;
      return (
        <VStack gap={6}>
          <VStack gap={1}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Text color="secondary">{data.garage.name}</Text>
              {data.garage.isDemo ? <DemoBadge /> : null}
            </HStack>
            <Heading level={1}>{formatRegNo(data.vehicle.regNo)}</Heading>
            <Text color="secondary">
              {[data.vehicle.make, data.vehicle.model].filter(Boolean).join(" ")} · job {data.job.number}
            </Text>
          </VStack>
          <ErrorBanner error={err} />
          {saved ? <Banner status="success" title={saved} isDismissable onDismiss={() => setSaved(undefined)} /> : null}

          <Section padding={4}>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center">
                <Heading level={2}>Status: {STAGE_LABELS[stage]}</Heading>
              </HStack>
              <Text type="supporting" color="secondary">
                Updated {formatDateTimeIST(data.job.stageChangedAt)}
                {data.job.promisedAt && stage !== "delivered" ? ` · expected by ${formatDateTimeIST(data.job.promisedAt)}` : ""}
              </Text>
              <Stepper activeStep={active} orientation="vertical" label="Repair progress" density="compact">
                {CUSTOMER_STAGES.map((s, i) => (
                  <Step key={s} step={i} label={STAGE_LABELS[s]} />
                ))}
              </Stepper>
            </VStack>
          </Section>

          {data.summary ? (
            <Section padding={4}>
              <VStack gap={3}>
                <Heading level={2}>Estimate</Heading>
                {waiting > 0 && !data.locked ? (
                  <Banner status="warning" title={`${waiting} item(s) need your decision`} description="Approve or decline each item. Work starts only on approved items." />
                ) : null}
                <List hasDividers>
                  {data.lines.map((l) => (
                    <ListItem
                      key={l.id}
                      label={l.description}
                      description={
                        <VStack gap={2}>
                          <Text type="supporting" color="secondary">
                            {l.kind === "labour" ? "Labour" : `Part · qty ${formatQty(l.qty)}`} · {formatINR(l.total)}
                            {l.gstRate > 0 ? ` incl. ${l.gstRate}% GST` : ""}
                          </Text>
                          {data.locked ? (
                            <HStack gap={1}>
                              <LineStatusBadge status={l.status} />
                            </HStack>
                          ) : (
                            <HStack gap={2} wrap="wrap">
                              <Button
                                size="sm"
                                variant={l.status === "approved" ? "primary" : "secondary"}
                                label={l.status === "approved" ? "Approved" : "Approve"}
                                clickAction={() => act(() => post(`/api/public/jobs/${token}/lines/${l.id}`, { decision: "approved", seen: seen(l) }))}
                              />
                              <Button
                                size="sm"
                                variant={l.status === "declined" ? "destructive" : "ghost"}
                                label={l.status === "declined" ? "Declined" : "Decline"}
                                clickAction={() => act(() => post(`/api/public/jobs/${token}/lines/${l.id}`, { decision: "declined", seen: seen(l) }))}
                              />
                            </HStack>
                          )}
                        </VStack>
                      }
                    />
                  ))}
                </List>
                <Divider />
                <HStack gap={2} hAlign="between">
                  <Text weight="semibold">Approved total</Text>
                  <Text weight="semibold" hasTabularNumbers>
                    {formatINR(data.summary.totalApproved)}
                  </Text>
                </HStack>
                {data.summary.totalDeclined > 0 ? (
                  <Text type="supporting" color="secondary">
                    Declined: {formatINR(data.summary.totalDeclined)}.
                  </Text>
                ) : null}
              </VStack>
            </Section>
          ) : (
            <Section padding={4}>
              <Text color="secondary">
                {data.locked ? "No estimate was shared for this visit." : "The garage is inspecting your vehicle. The estimate will appear here."}
              </Text>
            </Section>
          )}

          {data.invoice ? (
            <Section padding={4}>
              <VStack gap={3}>
                <HStack gap={2} hAlign="between" vAlign="center">
                  <Heading level={2}>Bill {data.invoice.number}</Heading>
                  <Badge variant={due > 0 ? "warning" : "success"} label={due > 0 ? "Payment due" : PAYMENT_STATE_LABELS[data.invoice.state]} />
                </HStack>
                <Text>
                  Total {formatINR(data.invoice.grandTotal)}
                  {due > 0 ? ` · balance ${formatINR(due)}` : ""}
                </Text>
                {due > 0 && data.invoice.upiLink ? <Button label={`Pay ${formatINR(due)} with UPI`} variant="primary" size="lg" href={data.invoice.upiLink} /> : null}
                {due > 0 ? <Text type="supporting" color="secondary">Or pay by cash or card at the counter. The garage confirms your payment.</Text> : null}
                <Link href={`/j/${token}/invoice`}>{data.invoice.isTaxInvoice ? "View tax invoice" : "View bill"}</Link>
              </VStack>
            </Section>
          ) : null}

          {data.photos.length ? (
            <Section padding={4}>
              <VStack gap={3}>
                <Heading level={2}>Inspection photos</Heading>
                <HStack gap={2} wrap="wrap">
                  {data.photos.map((p) => (
                    <Thumbnail key={p.id} src={p.url} alt={p.caption || "Inspection photo"} label={p.caption} onClick={() => window.open(p.url, "_blank")} />
                  ))}
                </HStack>
              </VStack>
            </Section>
          ) : null}

          <Section padding={4}>
            <VStack gap={2}>
              <Heading level={2}>Your messages</Heading>
              <Text type="supporting" color="secondary">
                {data.customer.name} · {data.customer.phone}. Change these any time.
              </Text>
              <CheckboxInput
                label="Service updates"
                description={CONSENT_TEXT.service_updates}
                value={data.customer.consentService}
                changeAction={(v) => act(() => post(`/api/public/jobs/${token}/consent`, { service_updates: v }), "Preference saved")}
              />
              <CheckboxInput
                label="Offers"
                description={CONSENT_TEXT.marketing}
                value={data.customer.consentMarketing}
                changeAction={(v) => act(() => post(`/api/public/jobs/${token}/consent`, { marketing: v }), "Preference saved")}
              />
            </VStack>
          </Section>
          <HStack gap={2} wrap="wrap">
            <Button label="Call the garage" href={`tel:${data.garage.phone}`} />
            <Button label="Book next service" href={`/b/${data.garage.slug}`} variant="ghost" />
          </HStack>
          <Text type="supporting" color="secondary">
            Powered by GaragePilot. This page updates automatically.
          </Text>
        </VStack>
      );
    })()
  );

  return (
    <Layout height="auto" contentWidth={640} content={<LayoutContent padding={4} isScrollable={false}>{body}</LayoutContent>} />
  );
}
