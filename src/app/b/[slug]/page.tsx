import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/BookingForm";
import { getDb } from "@/server/db/client";
import { getGarageBySlug, StoreError } from "@/server/store";

export const metadata: Metadata = { title: "Book a service" };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const q = await searchParams;
  let garage;
  try {
    garage = await getGarageBySlug(await getDb(), slug);
  } catch (e) {
    if (e instanceof StoreError) notFound();
    throw e;
  }
  const one = (v: string | string[] | undefined) => (typeof v === "string" && v.length <= 64 ? v : undefined);
  return <BookingForm garage={garage} dueId={one(q.due)} campaignToken={one(q.c)} />;
}
