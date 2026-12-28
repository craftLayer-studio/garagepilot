"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { Link } from "@astryxdesign/core/Link";
import { formatPhone } from "@/domain";
import { post } from "@/lib/client";
import { ErrorBanner } from "./common";

export function LoginForm({ demoStaff }: { demoStaff: { name: string; phone: string; role: string }[] }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [demoCode, setDemoCode] = useState<string>();
  const [error, setError] = useState<string>();

  const requestCode = async (p = phone) => {
    setError(undefined);
    try {
      const res = await post<{ demoCode?: string }>("/api/auth/otp", { phone: p });
      setSent(true);
      setDemoCode(res.demoCode);
      setCode("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const verify = async () => {
    setError(undefined);
    try {
      const res = await post<{ next: string }>("/api/auth/verify", { phone, code });
      window.location.href = res.next;
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Center>
      <VStack gap={4} maxWidth={420} width="100%" padding={4}>
        <VStack gap={1}>
          <Heading level={1}>Sign in to GaragePilot</Heading>
          <Text color="secondary">Staff and owners sign in with their mobile number and a one-time code.</Text>
        </VStack>
        <Card>
          <VStack gap={3}>
            <ErrorBanner error={error} />
            <TextInput label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={setPhone} placeholder="98000 00001" isReadOnly={sent} onEnter={() => requestCode()} />
            {sent ? (
              <VStack gap={3}>
                {demoCode ? <Banner status="info" title={`Demo OTP: ${demoCode}`} description="Shown on screen because this is a demo. No SMS is sent." /> : <Banner status="warning" title="No SMS service is connected yet" description="A code was prepared but not sent, so this number cannot sign in here for now." />}
                <TextInput label="6-digit code" inputMode="numeric" value={code} onChange={setCode} autoComplete="one-time-code" onEnter={verify} hasAutoFocus />
                <Button label="Sign in" variant="primary" clickAction={verify} isDisabled={code.length !== 6} />
                <Button label="Use another number" variant="ghost" onClick={() => { setSent(false); setDemoCode(undefined); }} />
              </VStack>
            ) : (
              <Button label="Get code" variant="primary" clickAction={() => requestCode()} isDisabled={phone.replace(/\D/g, "").length < 10} />
            )}
          </VStack>
        </Card>
        {demoStaff.length ? (
          <VStack gap={2}>
            <Heading level={2}>Demo accounts</Heading>
            <List hasDividers density="compact">
              {demoStaff.map((s) => (
                <ListItem
                  key={s.phone}
                  label={`${s.name} (${s.role})`}
                  description={formatPhone(s.phone)}
                  endContent={
                    <Button
                      size="sm"
                      label="Use"
                      clickAction={async () => {
                        setPhone(s.phone);
                        await requestCode(s.phone);
                      }}
                    />
                  }
                />
              ))}
            </List>
          </VStack>
        ) : null}
        <Link href="/">Back to home</Link>
      </VStack>
    </Center>
  );
}
