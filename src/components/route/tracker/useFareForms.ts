"use client";

import { useState, type FormEvent } from "react";
import type { TravelMode } from "@/lib/domain/types";
import { parseAmount } from "@/lib/engine/money";
import { messageOf, useToast } from "@/components/ui/Toast";
import { logPrice, setPriceTarget } from "@/components/route/usePrices";
import { runInBackground } from "@/lib/async";

type Busy = "seen" | "target" | null;

/** The two small forms of the price tracker: log a fare someone saw, and set a price alert. */
export function useFareForms(opts: {
  tripId: string;
  legKey: string;
  mode: TravelMode;
  noun: string;
  siteNames: readonly string[];
  money: (v: number) => string;
  onLogged: (site: string) => void;
}) {
  const { tripId, legKey, mode, noun, siteNames, money, onLogged } = opts;
  const toast = useToast();
  const [busy, setBusy] = useState<Busy>(null);
  const [site, setSite] = useState(siteNames[0] ?? "Other");
  const [seen, setSeen] = useState("");
  const [targetText, setTargetText] = useState("");

  const run = async (kind: Exclude<Busy, null>, work: () => Promise<void>) => {
    setBusy(kind);
    try {
      await work();
    } catch (e) {
      toast(messageOf(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const saveSeen = (e: FormEvent) => {
    e.preventDefault();
    const perPerson = parseAmount(seen);
    if (!perPerson) {
      toast("Enter the fare for one person, like 650.", "error");
      return;
    }
    runInBackground(
      run("seen", async () => {
        await logPrice(tripId, { legKey, source: site, mode, perPerson, by: "seen" });
        setSeen("");
        onLogged(site);
        toast(`Saved ${money(perPerson)} on ${site} for everyone on the trip.`);
      }),
    );
  };

  const saveTarget = (e: FormEvent) => {
    e.preventDefault();
    const perPerson = parseAmount(targetText);
    if (!perPerson) {
      toast("Enter a fare for one person, like 600.", "error");
      return;
    }
    runInBackground(
      run("target", async () => {
        await setPriceTarget(tripId, legKey, perPerson);
        setTargetText("");
        toast(`We’ll flag any fare under ${money(perPerson)} for this ${noun.toLowerCase()}.`);
      }),
    );
  };

  return { busy, site, setSite, seen, setSeen, targetText, setTargetText, saveSeen, saveTarget };
}
