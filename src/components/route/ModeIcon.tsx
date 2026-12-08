import {
  Bike,
  Bus,
  Car,
  Footprints,
  Plane,
  Ship,
  TrainFront,
  TramFront,
  type LucideIcon,
} from "lucide-react";
import type { TravelMode } from "@/lib/domain/types";

export const MODE_ICON: Record<TravelMode, LucideIcon> = {
  car: Car,
  bus: Bus,
  train: TrainFront,
  flight: Plane,
  bike: Bike,
  walk: Footprints,
  ferry: Ship,
  metro: TramFront,
};
