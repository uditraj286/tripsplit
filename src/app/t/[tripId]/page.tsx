"use client";

import { PageHeader } from "@/components/layout/PageHeader";
import { SpendByStop } from "@/components/overview/SpendByStop";
import { TotalCost } from "@/components/overview/TotalCost";
import { InsightCard } from "@/components/overview/InsightCard";
import { RecentExpenses, RouteStrip } from "@/components/overview/BottomRow";
import { KpiRow } from "@/components/overview/KpiRow";
import { HeatmapCard } from "@/components/overview/HeatmapCard";
import { DailyAreaCard } from "@/components/overview/DailyAreaCard";
import { ComparisonCard } from "@/components/overview/ComparisonCard";
import { WhoPaidCard } from "@/components/overview/WhoPaidCard";
import { SettledGauge } from "@/components/overview/SettledGauge";
import { AssistantCard } from "@/components/ai/AssistantCard";
import { ClosedBanner } from "@/components/settle/ClosedBanner";
import { useTripCtx } from "@/components/trip/TripContext";

/**
 * The trip dashboard, laid out like the reference (ADR-0012): KPI tiles and a tall heatmap, the daily-spend
 * area chart beside the assistant, then insights, who paid and the settled gauge, then the detail cards.
 */
export default function OverviewPage() {
  const { bundle } = useTripCtx();
  return (
    <>
      <PageHeader title="Trip overview" />
      <ClosedBanner />
      <div className="stagger grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        <KpiRow />
        <HeatmapCard />
        <DailyAreaCard />
        <AssistantCard tripId={bundle.trip.id} />
        <InsightCard />
        <WhoPaidCard />
        <SettledGauge />
        <SpendByStop />
        <TotalCost />
      </div>
      <div className="stagger mt-4 grid gap-4 md:grid-cols-2 lg:mt-5 lg:grid-cols-3 lg:gap-5">
        <ComparisonCard />
        <RouteStrip />
        <RecentExpenses />
      </div>
    </>
  );
}
