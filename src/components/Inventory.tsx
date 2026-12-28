"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Section } from "@astryxdesign/core/Section";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { formatDateTimeIST, formatINR, formatQty, GST_RATES } from "@/domain";
import { post, useLive } from "@/lib/client";
import type { listMovements, listParts } from "@/server/store";
import { ErrorBanner } from "./common";

type Data = { parts: Awaited<ReturnType<typeof listParts>>; movements: Awaited<ReturnType<typeof listMovements>> };
type Part = Data["parts"][number];

export function Inventory({ canEdit }: { canEdit: boolean }) {
  const { data, error, refresh } = useLive<Data>("/api/parts", 10000);
  const [err, setErr] = useState<string>();
  const [partId, setPartId] = useState<string>();
  const [qty, setQty] = useState<number | null>(null);
  const [cost, setCost] = useState<number | null>(null);
  const [supplier, setSupplier] = useState("");
  const [ref, setRef] = useState("");
  const [np, setNp] = useState({ name: "", brand: "", hsn: "", unit: "pc" });
  const [npGst, setNpGst] = useState("18");
  const [npCost, setNpCost] = useState<number | null>(null);
  const [npSell, setNpSell] = useState<number | null>(null);
  const [npReorder, setNpReorder] = useState<number | null>(2);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(undefined);
    try {
      await fn();
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  if (!data) return <ErrorBanner error={error} />;
  const low = data.parts.filter((p) => p.low);

  return (
    <VStack gap={6}>
      <VStack gap={1}>
        <Heading level={1}>Parts inventory</Heading>
        <Text color="secondary">
          {data.parts.length} parts · {low.length} at or below reorder level. Stock is deducted when a job is invoiced.
        </Text>
      </VStack>
      <ErrorBanner error={err ?? error} />
      <Table
        data={data.parts}
        idKey="id"
        density="compact"
        columns={[
          { key: "name", header: "Part", renderCell: (p) => <VStack gap={0.5}><Text weight="semibold">{p.name}</Text><Text type="supporting" color="secondary">{p.brand}</Text></VStack> },
          { key: "hsn", header: "HSN", renderCell: (p) => <Text type="supporting">{p.hsn} · {p.gstRate}%</Text> },
          { key: "stock", header: "Stock", align: "end", renderCell: (p) => <Text hasTabularNumbers>{formatQty(p.stock)} {p.unit}</Text> },
          { key: "reorder", header: "Reorder at", align: "end", renderCell: (p) => <Text hasTabularNumbers>{formatQty(p.reorderLevel)}</Text> },
          ...(canEdit ? [{ key: "cost", header: "Cost", align: "end" as const, renderCell: (p: Part) => <Text hasTabularNumbers>{formatINR(p.unitCost ?? 0)}</Text> }] : []),
          { key: "sell", header: "Price", align: "end", renderCell: (p) => <Text hasTabularNumbers>{formatINR(p.sellPrice)}</Text> },
          ...(canEdit ? [{ key: "margin", header: "Margin", align: "end" as const, renderCell: (p: Part) => <Text hasTabularNumbers>{p.marginPct}%</Text> }] : []),
          { key: "low", header: "", renderCell: (p) => (p.low ? <Badge variant="warning" label="Reorder" /> : null) },
        ]}
      />
      {canEdit ? (
        <Grid columns={{ minWidth: 320 }} gap={6}>
          <Section padding={4}>
            <VStack gap={3}>
              <Heading level={2}>Purchase entry</Heading>
              <Selector label="Part" hasSearch value={partId} onChange={(v) => setPartId(v ?? undefined)} placeholder="Choose a part" options={data.parts.map((p) => ({ value: p.id, label: `${p.brand} ${p.name}` }))} />
              <Grid columns={2} gap={3}>
                <NumberInput label="Quantity" value={qty} onChange={setQty} min={0.01} />
                <NumberInput label="Unit cost" units="₹" value={cost} onChange={setCost} min={0} />
              </Grid>
              <TextInput label="Supplier" value={supplier} onChange={setSupplier} placeholder="Pune Auto Spares" />
              <TextInput label="Supplier invoice no." value={ref} onChange={setRef} isOptional />
              <HStack gap={2}>
                <Button
                  label="Add stock"
                  variant="primary"
                  isDisabled={!partId || !qty || cost === null || !supplier}
                  clickAction={() => run(async () => { await post("/api/parts/purchase", { partId, qty, unitCost: cost, supplier, reference: ref }); setQty(null); setCost(null); setRef(""); })}
                />
              </HStack>
            </VStack>
          </Section>
          <Section padding={4}>
            <VStack gap={3}>
              <Heading level={2}>New part</Heading>
              <TextInput label="Name" value={np.name} onChange={(v) => setNp({ ...np, name: v })} />
              <Grid columns={2} gap={3}>
                <TextInput label="Brand" value={np.brand} onChange={(v) => setNp({ ...np, brand: v })} isOptional />
                <TextInput label="HSN" value={np.hsn} onChange={(v) => setNp({ ...np, hsn: v })} inputMode="numeric" placeholder="8708" />
                <Selector label="GST" value={npGst} onChange={(v) => setNpGst(v ?? "18")} options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))} />
                <TextInput label="Unit" value={np.unit} onChange={(v) => setNp({ ...np, unit: v })} placeholder="pc, L, set" />
                <NumberInput label="Cost" units="₹" value={npCost} onChange={setNpCost} min={0} />
                <NumberInput label="Selling price" units="₹" value={npSell} onChange={setNpSell} min={0} />
                <NumberInput label="Reorder level" value={npReorder} onChange={setNpReorder} min={0.01} />
              </Grid>
              <HStack gap={2}>
                <Button
                  label="Create part"
                  isDisabled={!np.name || !np.hsn || npCost === null || npSell === null || !npReorder}
                  clickAction={() => run(async () => { await post("/api/parts", { ...np, gstRate: Number(npGst), unitCost: npCost, sellPrice: npSell, reorderLevel: npReorder }); setNp({ name: "", brand: "", hsn: "", unit: "pc" }); setNpCost(null); setNpSell(null); })}
                />
              </HStack>
            </VStack>
          </Section>
        </Grid>
      ) : null}
      <VStack gap={2}>
        <Heading level={2}>Recent stock movements</Heading>
        <Table
          data={data.movements}
          idKey="id"
          density="compact"
          columns={[
            { key: "at", header: "When", renderCell: (m) => <Text type="supporting">{formatDateTimeIST(new Date(m.createdAt))}</Text> },
            { key: "part", header: "Part", renderCell: (m) => <Text>{m.partName}</Text> },
            { key: "kind", header: "Type", renderCell: (m) => <Badge variant={m.kind === "purchase" ? "info" : "neutral"} label={m.kind === "purchase" ? "Purchase" : "Used on job"} /> },
            { key: "qty", header: "Qty", align: "end", renderCell: (m) => <Text hasTabularNumbers>{m.qty > 0 ? "+" : "−"}{formatQty(Math.abs(m.qty))} {m.unit}</Text> },
            { key: "ref", header: "Reference", renderCell: (m) => <Text type="supporting">{[m.supplier, m.reference].filter(Boolean).join(" · ")}</Text> },
          ]}
        />
      </VStack>
    </VStack>
  );
}
