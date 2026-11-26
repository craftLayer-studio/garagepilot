import type { Metadata } from "next";
import { Board } from "@/components/Board";

export const metadata: Metadata = { title: "Workshop board" };

export default function BoardPage() {
  return <Board />;
}
