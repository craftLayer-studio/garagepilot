"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { TopNav, TopNavHeading, TopNavItem } from "@astryxdesign/core/TopNav";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { DemoBadge } from "./common";
import { post } from "@/lib/client";

type Role = "owner" | "advisor" | "mechanic";

const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/app", label: "Board", roles: ["owner", "advisor", "mechanic"] },
  { href: "/app/check-in", label: "Check-in", roles: ["owner", "advisor"] },
  { href: "/app/inventory", label: "Parts", roles: ["owner", "advisor", "mechanic"] },
  { href: "/app/reminders", label: "Reminders", roles: ["owner", "advisor"] },
  { href: "/app/customers", label: "Customers", roles: ["owner", "advisor"] },
  { href: "/app/outbox", label: "Outbox", roles: ["owner", "advisor"] },
  { href: "/owner", label: "Owner", roles: ["owner"] },
];

export function StaffShell({ role, name, isDemo, children }: { role: Role; name: string; isDemo: boolean; children: ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));
  return (
    <AppShell
      variant="surface"
      contentPadding={4}
      topNav={
        <TopNav
          label="GaragePilot navigation"
          heading={<TopNavHeading heading="GaragePilot" headingHref="/app" headerEndContent={isDemo ? <DemoBadge /> : undefined} />}
          startContent={
            <>
              {NAV.filter((n) => n.roles.includes(role)).map((n) => (
                <TopNavItem key={n.href} label={n.label} href={n.href} isSelected={active(n.href)} />
              ))}
            </>
          }
          endContent={
            <HStack gap={2} vAlign="center">
              <Text type="supporting" color="secondary">
                {name} · {role}
              </Text>
              <Button
                label="Sign out"
                variant="ghost"
                size="sm"
                clickAction={async () => {
                  await post("/api/auth/logout");
                  window.location.href = "/login";
                }}
              />
            </HStack>
          }
        />
      }
    >
      {children}
    </AppShell>
  );
}
