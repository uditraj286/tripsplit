import { BedDouble, Bus, Package, ShoppingBag, Ticket, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/domain/types";

export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; color: string }> = {
  stay: { label: "Stay", icon: BedDouble, color: "--green" },
  food: { label: "Food", icon: UtensilsCrossed, color: "--accent" },
  transport: { label: "Transport", icon: Bus, color: "--pink" },
  activities: { label: "Activities", icon: Ticket, color: "--violet" },
  shopping: { label: "Shopping", icon: ShoppingBag, color: "--amber" },
  other: { label: "Other", icon: Package, color: "--teal" },
};
