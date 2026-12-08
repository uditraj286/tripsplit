import type { Metadata } from "next";
import { JoinGate } from "@/components/trip/JoinGate";

export const metadata: Metadata = { title: "Join a trip" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <div className="min-h-dvh px-4">
      <JoinGate code={code.toUpperCase().slice(0, 6)} />
    </div>
  );
}
