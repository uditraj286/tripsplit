"use client";

import { ArrowRight, QrCode } from "lucide-react";
import { useState } from "react";
import QRCode from "qrcode";
import type { Transfer } from "@/lib/domain/types";
import type { TripBundle } from "@/lib/domain/types";
import { useTripCtx } from "@/components/trip/TripContext";
import { recordPayment } from "@/lib/data/actions";
import { formatMoney } from "@/lib/engine/money";
import { upiLink } from "@/lib/share";
import { Avatar } from "@/components/ui/Avatar";
import { btn } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";

type Member = TripBundle["members"][number];

/** One payment in the plan: who pays whom, with UPI / QR and "mark as paid". */
export function TransferRow({ t, step, of }: { t: Transfer; step?: number; of?: number }) {
  const { bundle, me } = useTripCtx();
  const from = bundle.members.find((m) => m.uid === t.from);
  const to = bundle.members.find((m) => m.uid === t.to);
  const iPay = t.from === me.uid;
  const iGet = t.to === me.uid;
  const involved = iPay || iGet;
  const tag = involvedTag(iPay, iGet);
  const showStep = Boolean(step && of && of > 1);

  return (
    <li
      className={`relative overflow-hidden rounded-2xl border bg-surface p-4 pl-5 shadow-card ${involved ? "border-accent/40" : "border-line"}`}
    >
      {involved && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-accent" />}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {showStep && (
          <span className="text-caption font-medium text-muted">
            Payment {step} of {of}
          </span>
        )}
        {tag && (
          <span className={`inline-flex rounded-md px-2 py-0.5 text-caption font-semibold ${tag.tone}`}>
            {tag.text}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <Parties from={from} to={to} iPay={iPay} iGet={iGet} />
        <p className="text-[1.25rem] font-bold tabular-nums">{formatMoney(t.amount, bundle.trip.currency)}</p>
      </div>
      <PayActions t={t} from={from} to={to} iPay={iPay} />
    </li>
  );
}

/** "You pay Riya" / "Aman pays you", with avatars. */
function Parties(props: { from: Member | undefined; to: Member | undefined; iPay: boolean; iGet: boolean }) {
  const { from, to, iPay, iGet } = props;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {from && <Avatar name={from.name} color={from.color} size={36} label={false} />}
      <span className="font-medium">{iPay ? "You" : from?.name}</span>
      <span className="inline-flex items-center gap-1 text-label text-muted">
        {iPay ? "pay" : "pays"} <ArrowRight size={14} aria-hidden="true" />
      </span>
      {to && <Avatar name={to.name} color={to.color} size={36} label={false} />}
      <span className="font-medium">{iGet ? "you" : to?.name}</span>
    </div>
  );
}

/** UPI deep link and QR (INR, when the payee added a UPI id), and "Mark as paid" for everyone. */
function PayActions({ t, from, to, iPay }: { t: Transfer; from?: Member; to?: Member; iPay: boolean }) {
  const { bundle, me } = useTripCtx();
  const toast = useToast();
  const [qr, setQr] = useState<string | null>(null);
  const cur = bundle.trip.currency;
  const link = upiFor(to, cur, t.amount, `${bundle.trip.name} settle-up`);

  const markPaid = async () => {
    try {
      await recordPayment(bundle, me, t, link ? "upi" : "cash");
      toast(`Recorded: ${from?.name} paid ${to?.name}`);
    } catch (err) {
      toast(messageOf(err), "error");
    }
  };
  const showQr = async () => {
    if (qr || !link) {
      setQr(null);
      return;
    }
    setQr(await QRCode.toDataURL(link, { margin: 1, width: 220 }));
  };

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-dashed border-line pt-3">
        {link && iPay && (
          <a href={link} className={`${btn.accent} !bg-good text-white hover:!bg-good/90 dark:text-black`}>
            Pay with UPI
          </a>
        )}
        {link && (
          <button type="button" onClick={showQr} className={btn.soft} aria-expanded={qr !== null}>
            <QrCode size={16} aria-hidden="true" /> {qr ? "Hide QR" : "UPI QR"}
          </button>
        )}
        <button type="button" onClick={markPaid} className={btn.soft}>
          Mark as paid
        </button>
        {!to?.upi && cur === "INR" && (
          <p className="self-center text-caption text-muted">{to?.name} hasn’t added a UPI id yet.</p>
        )}
      </div>
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element -- data: URL generated in the browser
        <img
          src={qr}
          alt={`UPI QR code to pay ${to?.name} ${formatMoney(t.amount, cur)}`}
          width={220}
          height={220}
          className="mt-3 rounded-2xl bg-white p-2"
        />
      )}
    </>
  );
}

/** A UPI link only for rupee trips where the payee added a UPI id. */
export function upiFor(
  to: Member | undefined,
  currency: string,
  amount: number,
  note: string,
): string | null {
  return to?.upi && currency === "INR" ? upiLink(to.upi, to.name, amount, note) : null;
}

function involvedTag(iPay: boolean, iGet: boolean): { text: string; tone: string } | null {
  if (iPay) return { text: "You pay", tone: "bg-accent-soft text-accent" };
  if (iGet) return { text: "You get paid", tone: "bg-good/10 text-good" };
  return null;
}
