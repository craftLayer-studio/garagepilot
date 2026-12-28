"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { Badge } from "@astryxdesign/core/Badge";
import { DEFAULT_INTERVALS, formatPhone } from "@/domain";
import { api, post, useLive } from "@/lib/client";
import type { getSettings } from "@/server/store";
import { ErrorBanner } from "./common";

type Data = Awaited<ReturnType<typeof getSettings>>;

export function Settings() {
  const { data, error, refresh } = useLive<Data>("/api/owner/settings", 0);
  const [form, setForm] = useState({ name: "", address: "", city: "", phone: "", gstin: "", upiVpa: "" });
  const [km, setKm] = useState<number | null>(10000);
  const [months, setMonths] = useState<number | null>(12);
  const [bay, setBay] = useState("");
  const [err, setErr] = useState<string>();
  const [ok, setOk] = useState<string>();

  useEffect(() => {
    if (!data) return;
    const o = data.org;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the saved settings into the form once they arrive
    setForm({ name: o.name, address: o.address, city: o.city, phone: o.phone, gstin: o.gstin ?? "", upiVpa: o.upiVpa ?? "" });
    setKm(o.serviceIntervalKm);
    setMonths(o.serviceIntervalMonths);
  }, [data]);

  if (!data) return <ErrorBanner error={error} />;
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setErr(undefined);
    setOk(undefined);
    try {
      await fn();
      setOk(msg);
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <VStack gap={6} maxWidth={720}>
      <Heading level={1}>Garage settings</Heading>
      <ErrorBanner error={err} />
      {ok ? <Banner status="success" title={ok} isDismissable onDismiss={() => setOk(undefined)} /> : null}
      <FormLayout>
        <TextInput label="Garage name" value={form.name} onChange={set("name")} />
        <TextInput label="Address" value={form.address} onChange={set("address")} />
        <Grid columns={{ minWidth: 200 }} gap={3}>
          <TextInput label="City" value={form.city} onChange={set("city")} />
          <TextInput label="Phone" value={form.phone} onChange={set("phone")} />
          <TextInput label="GSTIN" value={form.gstin} onChange={set("gstin")} isOptional description="Without one, bills carry no GST and are not tax invoices" />
          <TextInput label="UPI ID" value={form.upiVpa} onChange={set("upiVpa")} isOptional description="Used for UPI intent links on invoices" />
          <NumberInput label="Car service interval" units="km" value={km} onChange={setKm} min={500} max={50000} isIntegerOnly />
          <NumberInput label="Car service interval" units="months" value={months} onChange={setMonths} min={1} max={36} isIntegerOnly />
        </Grid>
        <Text type="supporting" color="secondary">
          Bikes are due after {DEFAULT_INTERVALS.bike.km.toLocaleString("en-IN")} km or {DEFAULT_INTERVALS.bike.months} months, or your interval if it is shorter.
        </Text>
        <HStack gap={2}>
          <Button
            label="Save settings"
            variant="primary"
            clickAction={() =>
              run(
                () => api("/api/owner/settings", "PUT", { ...form, gstin: form.gstin || null, upiVpa: form.upiVpa || null, serviceIntervalKm: km, serviceIntervalMonths: months }),
                "Settings saved",
              )
            }
          />
        </HStack>
      </FormLayout>
      <VStack gap={2}>
        <Heading level={2}>Bays</Heading>
        <List hasDividers density="compact">
          {data.bays.map((b) => (
            <ListItem key={b.id} label={b.name} endContent={<Button size="sm" variant="ghost" label="Remove" clickAction={() => run(() => api(`/api/owner/bays/${b.id}`, "DELETE"), "Bay removed")} />} />
          ))}
        </List>
        <HStack gap={2} vAlign="end">
          <TextInput label="New bay" value={bay} onChange={setBay} placeholder="Bay 7" />
          <Button label="Add bay" isDisabled={!bay} clickAction={() => run(async () => { await post("/api/owner/bays", { name: bay }); setBay(""); }, "Bay added")} />
        </HStack>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Team</Heading>
        <Text type="supporting" color="secondary">Staff sign in with these numbers. Adding staff is planned.</Text>
        <List hasDividers density="compact">
          {data.team.map((t) => (
            <ListItem key={t.id} label={t.name} description={formatPhone(t.phone)} endContent={<Badge variant="neutral" label={t.role} />} />
          ))}
        </List>
      </VStack>
    </VStack>
  );
}
