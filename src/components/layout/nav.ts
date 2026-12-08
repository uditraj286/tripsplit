import { ChartPie, Handshake, LayoutGrid, Receipt, Route, Scale, Sparkles, Users } from "lucide-react";

export const TRIP_NAV = [
  { slug: "", label: "Overview", icon: LayoutGrid },
  { slug: "route", label: "Route", icon: Route },
  { slug: "expenses", label: "Expenses", icon: Receipt },
  { slug: "balances", label: "Balances", icon: Scale },
  { slug: "settle", label: "Settle up", icon: Handshake },
  { slug: "assistant", label: "Ask TripSplit", icon: Sparkles },
  { slug: "insights", label: "Insights", icon: ChartPie },
  { slug: "people", label: "People", icon: Users },
] as const;

export const tripHref = (tripId: string, slug: string) => (slug ? `/t/${tripId}/${slug}` : `/t/${tripId}`);
