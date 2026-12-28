"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { CONSENT_NOTICE_VERSION, CONSENT_TEXT, formatPhone } from "@/domain";
import { post } from "@/lib/client";
import { DemoBadge, ErrorBanner } from "./common";

interface Garage {
  name: string;
  city: string;
  address: string;
  phone: string;
  isDemo: boolean;
  slug: string;
}

function tomorrowIST(): string {
  const d = new Date(Date.now() + 330 * 60_000 + 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function BookingForm({ garage, dueId, campaignToken }: { garage: Garage; dueId?: string; campaignToken?: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [regNo, setRegNo] = useState("");
  const [date, setDate] = useState(tomorrowIST());
  const [note, setNote] = useState("");
  const [svc, setSvc] = useState(false);
  const [mkt, setMkt] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const submit = async () => {
    setError(undefined);
    try {
      await post(`/api/public/garages/${garage.slug}/bookings`, {
        name,
        phone,
        regNo,
        preferredDate: date,
        note,
        consent: { service_updates: svc, marketing: mkt },
        dueId,
        campaignToken,
      });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Layout
      height="auto"
      contentWidth={640}
      content={
        <LayoutContent padding={4} isScrollable={false}>
          <VStack gap={5}>
            <VStack gap={1}>
              <HStack gap={2} vAlign="center">
                <Heading level={1}>{garage.name}</Heading>
                {garage.isDemo ? <DemoBadge /> : null}
              </HStack>
              <Text color="secondary">
                {garage.address}, {garage.city}
              </Text>
            </VStack>
            {done ? (
              <Banner
                status="success"
                title="Request received"
                description={`The garage sees your request and checks the date. ${garage.phone ? `To be sure of the slot, call ${formatPhone(garage.phone)}. ` : ""}If this number is already saved at the garage, its name and message choices stay as they are.`}
              />
            ) : (
              <FormLayout>
                <Heading level={2}>Book a service</Heading>
                {dueId ? <Text color="secondary">Booking from your service reminder.</Text> : null}
                <ErrorBanner error={error} />
                <TextInput label="Your name" value={name} onChange={setName} isRequired autoComplete="name" />
                <TextInput label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={setPhone} isRequired placeholder="98765 43210" autoComplete="tel" />
                <TextInput label="Vehicle number" value={regNo} onChange={setRegNo} isRequired placeholder="MH12AB1234" autoCapitalize="characters" />
                <TextInput label="Preferred date (YYYY-MM-DD)" value={date} onChange={setDate} isRequired />
                <TextArea label="What do you need?" value={note} onChange={setNote} rows={2} isOptional placeholder="Periodic service, AC check" />
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    Optional. Tick only if you agree (notice {CONSENT_NOTICE_VERSION}). You can opt out any time.
                  </Text>
                  <CheckboxInput label="Service updates" description={CONSENT_TEXT.service_updates} value={svc} onChange={setSvc} />
                  <CheckboxInput label="Offers" description={CONSENT_TEXT.marketing} value={mkt} onChange={setMkt} />
                </VStack>
                <Button label="Request booking" variant="primary" size="lg" clickAction={submit} />
              </FormLayout>
            )}
          </VStack>
        </LayoutContent>
      }
    />
  );
}
