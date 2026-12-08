import { CalendarCheck, Handshake, IndianRupee, MessageSquareText } from "lucide-react";

const WHY = [
  {
    icon: Handshake,
    value: "12 → 3",
    title: "The fewest payments",
    text: "In the demo, 12 separate paybacks become 3 UPI payments.",
  },
  {
    icon: CalendarCheck,
    value: "Day 4",
    title: "Fair to late joiners",
    text: "Join on Day 4, pay from Day 4. Leave early, stop paying.",
  },
  {
    icon: IndianRupee,
    value: "₹0.01",
    title: "Exact to the paisa",
    text: "All money maths is done by tested code, never by AI.",
  },
  {
    icon: MessageSquareText,
    value: "AI",
    title: "Type it like a message",
    text: "“Riya paid 2400 for dinner, split all” becomes a draft to check.",
  },
] as const;

/** Why TripSplit, as the dashboard's KPI tiles (ADR-0012): label, a big figure, one line. */
export function WhyCards() {
  return (
    <section aria-labelledby="why" className="py-8 sm:py-10">
      <h2 id="why" className="mb-5 text-display text-ink">
        Why groups use TripSplit
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {WHY.map((w) => (
          <li key={w.title} className="glass-card flex flex-col rounded-card p-5 sm:p-6">
            <p className="flex items-center gap-2 text-[0.95rem] text-muted">
              <w.icon size={18} aria-hidden="true" /> {w.title}
            </p>
            <p className="mt-6 text-stat text-ink">{w.value}</p>
            <p className="mt-2 text-label leading-relaxed text-muted">{w.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
