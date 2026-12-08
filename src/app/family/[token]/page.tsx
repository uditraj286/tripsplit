import type { Metadata } from "next";
import { FamilyPage } from "@/components/family/FamilyPage";

export const metadata: Metadata = {
  title: "Family view",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Read-only trip progress for family, opened from a secret link with no sign-in. */
export default async function FamilyRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <FamilyPage token={/^[A-Za-z0-9_-]{20,40}$/.test(token) ? token : null} />;
}
