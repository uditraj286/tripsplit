import { Castle, Church, Landmark, Leaf, type LucideIcon, ShoppingBag, Camera } from "lucide-react";
import type { SightKind } from "@/lib/places/sights";

export const KIND_ICON: Record<SightKind, LucideIcon> = {
  fort: Castle,
  temple: Church,
  museum: Landmark,
  nature: Leaf,
  market: ShoppingBag,
  landmark: Camera,
};

export const KIND_LABEL: Record<SightKind, string> = {
  fort: "Fort",
  temple: "Temple",
  museum: "Museum",
  nature: "Outdoors",
  market: "Market",
  landmark: "Landmark",
};
