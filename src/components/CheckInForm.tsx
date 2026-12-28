"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { FileInput } from "@astryxdesign/core/FileInput";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { Banner } from "@astryxdesign/core/Banner";
import {
  CHECKLIST_ITEMS,
  CONSENT_NOTICE_VERSION,
  CONSENT_TEXT,
  emptyChecklist,
  FUEL_LABELS,
  FUEL_LEVELS,
  formatPhone,
  type CheckResult,
  type FuelLevel,
} from "@/domain";
import { api, post } from "@/lib/client";
import { ErrorBanner } from "./common";

const CHECK_OPTIONS = [
  { value: "na", label: "Not checked" },
  { value: "ok", label: "OK" },
  { value: "attention", label: "Needs attention" },
  { value: "urgent", label: "Urgent" },
];

const PROMISE_OPTIONS = [
  { value: "0", label: "No promise time" },
  { value: "2", label: "In 2 hours" },
  { value: "4", label: "In 4 hours" },
  { value: "8", label: "This evening (8 h)" },
  { value: "24", label: "Tomorrow (24 h)" },
];

export async function uploadPhotos(jobId: string, files: File[]) {
  for (const f of files) {
    const form = new FormData();
    form.append("photo", f);
    form.append("caption", f.name.replace(/\.[a-z]+$/i, "").slice(0, 60));
    await api(`/api/jobs/${jobId}/photos`, "POST", form);
  }
}

export function CheckInForm({ initialRegNo = "" }: { initialRegNo?: string }) {
  const router = useRouter();
  const [regNo, setRegNo] = useState(initialRegNo);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("car");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [fuel, setFuel] = useState("petrol");
  const [odometer, setOdometer] = useState<number | null>(null);
  const [fuelLevel, setFuelLevel] = useState<FuelLevel>("half");
  const [complaints, setComplaints] = useState("");
  const [checklist, setChecklist] = useState<Record<string, CheckResult>>(emptyChecklist());
  const [promise, setPromise] = useState("4");
  const [consentService, setConsentService] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const [lookupNote, setLookupNote] = useState<string>();

  const lookup = async () => {
    setError(undefined);
    try {
      const { result } = await api<{
        result: null | {
          vehicle: { kind: string; make: string; model: string; fuel: string; lastOdometerKm: number | null };
          customer: { name: string; phone: string; consentService: boolean; consentMarketing: boolean } | null;
        };
      }>(`/api/vehicles/lookup?reg=${encodeURIComponent(regNo)}`, "GET");
      if (!result) {
        setLookupNote("New vehicle: fill in the details below.");
        return;
      }
      setKind(result.vehicle.kind);
      setMake(result.vehicle.make);
      setModel(result.vehicle.model);
      setFuel(result.vehicle.fuel);
      if (result.customer) {
        setPhone(formatPhone(result.customer.phone));
        setName(result.customer.name);
        setConsentService(result.customer.consentService);
        setConsentMarketing(result.customer.consentMarketing);
      }
      setLookupNote(
        `Returning vehicle${result.customer ? ` of ${result.customer.name}` : ""}. Last odometer ${result.vehicle.lastOdometerKm?.toLocaleString("en-IN") ?? "unknown"} km.`,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const submit = async () => {
    setError(undefined);
    try {
      const hours = Number(promise);
      const res = await post<{ id: string }>("/api/jobs", {
        regNo,
        phone,
        name,
        kind,
        make,
        model,
        fuel,
        odometerKm: odometer ?? -1,
        fuelLevel,
        complaints: complaints.split("\n").map((c) => c.trim()).filter(Boolean),
        checklist,
        promisedAt: hours > 0 ? Date.now() + hours * 3_600_000 : undefined,
        consent: { service_updates: consentService, marketing: consentMarketing },
      });
      if (photos.length) await uploadPhotos(res.id, photos);
      router.push(`/app/jobs/${res.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <VStack gap={6} maxWidth={760}>
      <VStack gap={1}>
        <Heading level={1}>Vehicle check-in</Heading>
        <Text color="secondary">Creates a digital job card and prepares a message with the live status link (simulated, not sent).</Text>
      </VStack>
      <ErrorBanner error={error} />
      <FormLayout>
        <VStack gap={0}>
          <VStack gap={3}>
            <Heading level={2}>Vehicle</Heading>
            <HStack gap={2} vAlign="end">
              <TextInput label="Registration number" value={regNo} onChange={setRegNo} placeholder="MH12AB1234" isRequired autoCapitalize="characters" onEnter={lookup} />
              <Button label="Look up" clickAction={lookup} isDisabled={regNo.length < 4} />
            </HStack>
            {lookupNote ? <Banner status="info" title={lookupNote} /> : null}
            <SegmentedControl label="Vehicle type" value={kind} onChange={setKind}>
              <SegmentedControlItem value="car" label="Car" />
              <SegmentedControlItem value="bike" label="Bike" />
            </SegmentedControl>
            <Grid columns={{ minWidth: 200 }} gap={3}>
              <TextInput label="Make" value={make} onChange={setMake} placeholder="Maruti Suzuki" />
              <TextInput label="Model" value={model} onChange={setModel} placeholder="Swift" />
              <Selector
                label="Fuel"
                value={fuel}
                onChange={(v) => setFuel(v ?? "petrol")}
                options={["petrol", "diesel", "cng", "electric", "hybrid"].map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) }))}
              />
              <NumberInput label="Odometer" units="km" value={odometer} onChange={setOdometer} min={0} isIntegerOnly isRequired />
              <Selector
                label="Fuel level"
                value={fuelLevel}
                onChange={(v) => setFuelLevel((v as FuelLevel) ?? "half")}
                options={FUEL_LEVELS.map((f) => ({ value: f, label: FUEL_LABELS[f] }))}
              />
              <Selector label="Promised delivery" value={promise} onChange={(v) => setPromise(v ?? "0")} options={PROMISE_OPTIONS} />
            </Grid>
          </VStack>
        </VStack>

        <VStack gap={0}>
          <VStack gap={3}>
            <Heading level={2}>Customer</Heading>
            <Grid columns={{ minWidth: 220 }} gap={3}>
              <TextInput label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={setPhone} placeholder="98765 43210" isRequired />
              <TextInput label="Name" value={name} onChange={setName} placeholder="Customer name" isRequired />
            </Grid>
            <VStack gap={2}>
              <Text type="supporting" color="secondary">
                Ask the customer and tick only what they agree to. Both are optional and can be changed any time from the status page
                (notice {CONSENT_NOTICE_VERSION}).
              </Text>
              <CheckboxInput label="Service updates on WhatsApp" description={CONSENT_TEXT.service_updates} value={consentService} onChange={setConsentService} />
              <CheckboxInput label="Offers and promotions" description={CONSENT_TEXT.marketing} value={consentMarketing} onChange={setConsentMarketing} />
            </VStack>
          </VStack>
        </VStack>

        <VStack gap={0}>
          <VStack gap={3}>
            <Heading level={2}>Complaints and inspection</Heading>
            <TextArea
              label="Complaints"
              description="One per line, in the customer's words"
              value={complaints}
              onChange={setComplaints}
              rows={3}
              placeholder={"Noise from front wheels when braking\nPeriodic service"}
              isRequired
            />
            <Grid columns={{ minWidth: 220 }} gap={3}>
              {CHECKLIST_ITEMS.map((item) => (
                <Selector
                  key={item}
                  label={item}
                  value={checklist[item]}
                  onChange={(v) => setChecklist((c) => ({ ...c, [item]: (v as CheckResult) ?? "na" }))}
                  options={CHECK_OPTIONS}
                />
              ))}
            </Grid>
            <FileInput
              label="Inspection photos"
              description="Dents, scratches, worn parts. JPEG, PNG or WebP, up to 5 MB each."
              value={photos}
              onChange={(f) => setPhotos(Array.isArray(f) ? f : f ? [f] : [])}
              accept="image/jpeg,image/png,image/webp"
              isMultiple
              maxFiles={8}
              maxSize={5 * 1024 * 1024}
              mode="dropzone"
              isOptional
            />
          </VStack>
        </VStack>
        <Button label="Create job card" variant="primary" size="lg" clickAction={submit} />
      </FormLayout>
    </VStack>
  );
}
