"use client";

import { Button } from "@astryxdesign/core/Button";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return <Button label={label} variant="primary" onClick={() => window.print()} />;
}
