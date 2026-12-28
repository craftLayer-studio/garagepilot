import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import {
  billTitle,
  formatDateIST,
  formatINR,
  formatPhone,
  formatQty,
  formatRegNo,
  isTaxInvoice,
  PAYMENT_STATE_LABELS,
  paymentState,
  plainLine,
  type TaxedLine,
} from "@/domain";
import { PrintButton } from "./PrintButton";

export interface InvoiceViewProps {
  org: { name: string; gstin: string | null; address: string; city: string; phone: string; stateCode: string; isDemo: boolean };
  invoice: {
    number: string;
    issuedAt: Date;
    lines: unknown[];
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    roundOff: number;
    grandTotal: number;
    paid: number;
    status: string;
    partsTaxable: number;
    labourTaxable: number;
  };
  customer: { name: string; phone: string };
  vehicle: { regNo: string; make: string; model: string };
  jobNumber: string;
  odometerKm: number;
  upiLink: string | null;
  upiQr: string | null;
}

/**
 * Printable bill. With a GSTIN it is a tax invoice: parts with HSN, labour with SAC, CGST/SGST split.
 * Without one it is a plain bill that shows no GST at all.
 */
export function InvoiceView({ org, invoice, customer, vehicle, jobNumber, odometerKm, upiLink, upiQr }: InvoiceViewProps) {
  const lines = invoice.lines as TaxedLine[];
  const due = invoice.grandTotal - invoice.paid;
  const taxInvoice = isTaxInvoice(org.gstin, lines);
  const title = billTitle(taxInvoice);
  const state = paymentState(invoice);
  return (
    <VStack gap={5} maxWidth={860}>
      <HStack gap={2} className="gp-noprint">
        <PrintButton label={taxInvoice ? "Print invoice" : "Print bill"} />
      </HStack>
      <HStack gap={4} hAlign="between" vAlign="start" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>{org.name}</Heading>
          <Text>
            {org.address}, {org.city}
          </Text>
          <Text>Phone {formatPhone(org.phone)}</Text>
          {taxInvoice ? <Text>GSTIN {org.gstin}</Text> : null}
          {org.isDemo ? <Text color="secondary">Demo garage: not a real bill.</Text> : null}
        </VStack>
        <VStack gap={1} hAlign="end">
          <Heading level={2}>{title}</Heading>
          <Text weight="semibold">{invoice.number}</Text>
          <Text>{formatDateIST(invoice.issuedAt)}</Text>
          <Badge variant={due > 0 ? "warning" : "success"} label={PAYMENT_STATE_LABELS[state]} />
        </VStack>
      </HStack>
      <MetadataList columns="multi">
        <MetadataListItem label="Billed to">
          <Text>
            {customer.name}, {formatPhone(customer.phone)}
          </Text>
        </MetadataListItem>
        <MetadataListItem label="Vehicle">
          <Text>
            {formatRegNo(vehicle.regNo)} · {[vehicle.make, vehicle.model].filter(Boolean).join(" ")}
          </Text>
        </MetadataListItem>
        <MetadataListItem label="Job card">
          <Text>
            {jobNumber} · {odometerKm.toLocaleString("en-IN")} km
          </Text>
        </MetadataListItem>
        {taxInvoice ? (
          <MetadataListItem label="Place of supply">
            <Text>State code {org.stateCode}</Text>
          </MetadataListItem>
        ) : null}
      </MetadataList>
      {taxInvoice ? <TaxLines lines={lines} /> : <PlainLines lines={lines} />}
      <HStack gap={6} hAlign="between" vAlign="start" wrap="wrap">
        <VStack gap={2}>
          {upiLink && due > 0 ? (
            <VStack gap={2}>
              <Text weight="semibold">Scan to pay {formatINR(due)} by UPI</Text>
              {upiQr ? <img src={upiQr} alt="UPI payment QR code" width={160} height={160} /> : null}
              <HStack gap={2} className="gp-noprint">
                <Button label="Pay with UPI app" href={upiLink} variant="primary" />
              </HStack>
            </VStack>
          ) : null}
          {taxInvoice ? (
            <Text type="supporting" color="secondary">
              Parts {formatINR(invoice.partsTaxable)} and labour {formatINR(invoice.labourTaxable)} before GST.
            </Text>
          ) : null}
        </VStack>
        <MetadataList>
          {taxInvoice ? (
            <MetadataListItem label="Taxable value">
              <Text hasTabularNumbers>{formatINR(invoice.taxable)}</Text>
            </MetadataListItem>
          ) : null}
          {taxInvoice ? (
            <MetadataListItem label="CGST">
              <Text hasTabularNumbers>{formatINR(invoice.cgst)}</Text>
            </MetadataListItem>
          ) : null}
          {taxInvoice ? (
            <MetadataListItem label="SGST">
              <Text hasTabularNumbers>{formatINR(invoice.sgst)}</Text>
            </MetadataListItem>
          ) : null}
          {taxInvoice && invoice.igst ? (
            <MetadataListItem label="IGST">
              <Text hasTabularNumbers>{formatINR(invoice.igst)}</Text>
            </MetadataListItem>
          ) : null}
          <MetadataListItem label="Round off">
            <Text hasTabularNumbers>{formatINR(invoice.roundOff)}</Text>
          </MetadataListItem>
          <MetadataListItem label={taxInvoice ? "Grand total" : "Total"}>
            <Text hasTabularNumbers weight="bold">
              {formatINR(invoice.grandTotal)}
            </Text>
          </MetadataListItem>
          <MetadataListItem label="Paid">
            <Text hasTabularNumbers>{formatINR(invoice.paid)}</Text>
          </MetadataListItem>
          <MetadataListItem label="Balance due">
            <Text hasTabularNumbers weight="semibold">
              {formatINR(due)}
            </Text>
          </MetadataListItem>
        </MetadataList>
      </HStack>
    </VStack>
  );
}

function TaxLines({ lines }: { lines: TaxedLine[] }) {
  return (
    <Table density="compact">
      <TableHeader>
        <TableRow>
          <TableHeaderCell>Description</TableHeaderCell>
          <TableHeaderCell>HSN/SAC</TableHeaderCell>
          <TableHeaderCell>Qty</TableHeaderCell>
          <TableHeaderCell>Rate</TableHeaderCell>
          <TableHeaderCell>Taxable</TableHeaderCell>
          <TableHeaderCell>GST</TableHeaderCell>
          <TableHeaderCell>CGST</TableHeaderCell>
          <TableHeaderCell>SGST</TableHeaderCell>
          <TableHeaderCell>Total</TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((l, i) => (
          <TableRow key={i}>
            <TableCell>
              <Text>
                {l.description} {l.kind === "labour" ? "(labour)" : ""}
              </Text>
            </TableCell>
            <TableCell>
              <Text>{l.code}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatQty(l.qty)}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatINR(l.unitPrice)}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatINR(l.taxable)}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{l.gstRate}%</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatINR(l.cgst)}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatINR(l.sgst)}</Text>
            </TableCell>
            <TableCell>
              <Text hasTabularNumbers>{formatINR(l.total)}</Text>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PlainLines({ lines }: { lines: TaxedLine[] }) {
  return (
    <Table density="compact">
      <TableHeader>
        <TableRow>
          <TableHeaderCell>Description</TableHeaderCell>
          <TableHeaderCell>Qty</TableHeaderCell>
          <TableHeaderCell>Rate</TableHeaderCell>
          <TableHeaderCell>Amount</TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((l, i) => {
          const { unitPrice, amount } = plainLine(l);
          return (
            <TableRow key={i}>
              <TableCell>
                <Text>
                  {l.description} {l.kind === "labour" ? "(labour)" : ""}
                </Text>
              </TableCell>
              <TableCell>
                <Text hasTabularNumbers>{formatQty(l.qty)}</Text>
              </TableCell>
              <TableCell>
                <Text hasTabularNumbers>{formatINR(unitPrice)}</Text>
              </TableCell>
              <TableCell>
                <Text hasTabularNumbers>{formatINR(amount)}</Text>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
