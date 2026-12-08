"use client";

import { UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { FamilyLinkCard } from "@/components/trip/FamilyLinkCard";
import { Dialog } from "@/components/ui/Dialog";
import { Avatar } from "@/components/ui/Avatar";
import { ErrorNote } from "@/components/ui/States";
import { btn, input } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";
import { addGuest, setLeft, setRejoined, setRole, updateProfile } from "@/lib/data/actions";
import type { Member } from "@/lib/domain/types";
import { isCurrent, joinedAt } from "@/lib/engine/eligibility";
import { formatWhen, fromLocalInput, toLocalInput } from "@/lib/datetime";
import { isUpiId } from "@/lib/share";
import { TripSettings } from "@/components/trip/TripSettings";

type Modal = { kind: "left" | "rejoin"; m: Member } | { kind: "guest" } | { kind: "me" } | null;

export default function PeoplePage() {
  const { bundle, me, admin } = useTripCtx();
  const toast = useToast();
  const [modal, setModal] = useState<Modal>(null);
  const [qr, setQr] = useState<string | null>(null);
  const joinUrl =
    typeof window === "undefined" ? "" : `${window.location.origin}/join/${bundle.trip.joinCode}`;
  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 180 }).then(setQr, () => setQr(null));
  }, [joinUrl]);

  const act = async (task: Promise<void>, ok: string) => {
    try {
      await task;
      toast(ok);
      setModal(null);
    } catch (err) {
      toast(messageOf(err), "error");
    }
  };

  return (
    <>
      <PageHeader title="People" hint="Who is on the trip. Invite friends, or mark someone as left." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          id="members"
          title={`${bundle.members.length} people`}
          className="lg:col-span-2"
          action={
            admin ? (
              <button type="button" onClick={() => setModal({ kind: "guest" })} className={btn.soft}>
                <UserPlus size={16} aria-hidden="true" /> Add someone
              </button>
            ) : undefined
          }
        >
          <ul className="divide-y divide-line">
            {bundle.members.map((m) => {
              const here = isCurrent(m);
              return (
                <li key={m.uid} className="flex flex-wrap items-center gap-3 py-4">
                  <Avatar name={m.name} color={m.color} size={44} label={false} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {m.name}
                      {m.uid === me.uid && <span className="text-muted">(you)</span>}
                      <span
                        className={`rounded-full px-2 py-0.5 text-caption ${m.role === "admin" ? "bg-ink text-surface" : "bg-subtle text-muted"}`}
                      >
                        {m.role === "admin" ? "Admin" : "Member"}
                      </span>
                      {!here && (
                        <span className="rounded-full bg-warn/10 px-2 py-0.5 text-caption text-warn">
                          Left
                        </span>
                      )}
                      {m.uid.startsWith("guest_") && (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-caption text-muted">
                          No app
                        </span>
                      )}
                    </p>
                    <p className="text-caption text-muted">
                      {stayText(m, bundle.trip.timeZone)}
                      {m.upi ? ` · UPI ${m.upi}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {m.uid === me.uid && (
                      <button type="button" onClick={() => setModal({ kind: "me" })} className={btn.soft}>
                        Edit me
                      </button>
                    )}
                    {admin && here && (
                      <button
                        type="button"
                        onClick={() => setModal({ kind: "left", m })}
                        className={btn.soft}
                      >
                        Mark as left
                      </button>
                    )}
                    {admin && !here && (
                      <button
                        type="button"
                        onClick={() => setModal({ kind: "rejoin", m })}
                        className={btn.soft}
                      >
                        Mark as back
                      </button>
                    )}
                    {admin && m.uid !== me.uid && (
                      <button
                        type="button"
                        onClick={() =>
                          act(
                            setRole(bundle, me, m, m.role === "admin" ? "member" : "admin"),
                            `${m.name} is now ${m.role === "admin" ? "a member" : "an admin"}`,
                          )
                        }
                        className={btn.ghost}
                      >
                        {m.role === "admin" ? "Make member" : "Make admin"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="grid content-start gap-5">
          <Card id="invite" title="Invite friends">
            <p className="text-label text-muted">
              Share the link or code. People who join later are only charged from the moment they join.
            </p>
            <p
              className="mt-4 font-mono text-[2rem] font-semibold tracking-[0.3em]"
              aria-label={`Join code ${bundle.trip.joinCode.split("").join(" ")}`}
            >
              {bundle.trip.joinCode}
            </p>
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element -- data: URL generated in the browser
              <img
                src={qr}
                width={180}
                height={180}
                alt="QR code for the join link"
                className="mt-3 rounded-2xl bg-white p-2"
              />
            )}
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(joinUrl).then(() => toast("Invite link copied"))}
              className={`${btn.primary} mt-4 w-full`}
            >
              Copy invite link
            </button>
          </Card>
          <FamilyLinkCard />
          {admin && <TripSettings />}
        </div>
      </div>

      <Dialog open={modal !== null} onClose={() => setModal(null)} title={modalTitle(modal)}>
        {modal?.kind === "left" && (
          <WhenForm
            label="Left at"
            hint="They won’t be included by default in anything after this moment."
            onSave={(at) => act(setLeft(bundle, me, modal.m, at), `${modal.m.name} marked as left`)}
          />
        )}
        {modal?.kind === "rejoin" && (
          <WhenForm
            label="Back from"
            hint="They’ll be included again from this moment."
            onSave={(at) => act(setRejoined(bundle, me, modal.m, at), `${modal.m.name} is back on the trip`)}
          />
        )}
        {modal?.kind === "guest" && (
          <GuestForm
            onSave={(name, at) => act(addGuest(bundle, me, name, at), `${name} added`)}
            notBefore={bundle.members[0] ? joinedAt(bundle.members[0]) : 0}
          />
        )}
        {modal?.kind === "me" && (
          <MeForm
            m={bundle.members.find((x) => x.uid === me.uid)}
            onSave={(name, upi) =>
              act(
                updateProfile(bundle, me, bundle.members.find((x) => x.uid === me.uid) as Member, {
                  name,
                  upi: upi || undefined,
                }),
                "Saved",
              )
            }
          />
        )}
      </Dialog>
    </>
  );
}

function modalTitle(m: Modal): string {
  if (!m) return "";
  if (m.kind === "left") return `${m.m.name} left the trip`;
  if (m.kind === "rejoin") return `${m.m.name} is back`;
  if (m.kind === "guest") return "Add someone without the app";
  return "Your name and UPI id";
}

function WhenForm({
  label,
  hint,
  defaultAt,
  onSave,
}: {
  label: string;
  hint: string;
  defaultAt?: number;
  onSave: (at: number) => void;
}) {
  const [v, setV] = useState(() => toLocalInput(defaultAt ?? Date.now()));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const at = fromLocalInput(v);
        if (at) onSave(at);
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="when" className="mb-1 block text-label font-medium">
          {label}
        </label>
        <input
          id="when"
          type="datetime-local"
          className={input}
          value={v}
          onChange={(e) => setV(e.target.value)}
          aria-describedby="when-hint"
        />
        <p id="when-hint" className="mt-1 text-caption text-muted">
          {hint}
        </p>
      </div>
      <button type="submit" className={`${btn.primary} w-full`}>
        Save
      </button>
    </form>
  );
}

function GuestForm({ onSave, notBefore }: { onSave: (name: string, at: number) => void; notBefore: number }) {
  const [name, setName] = useState("");
  const [v, setV] = useState(() => toLocalInput(Math.max(notBefore, Date.now())));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const at = fromLocalInput(v);
        if (!name.trim()) return setError("Enter their name.");
        if (at) onSave(name.trim(), at);
      }}
      className="space-y-4"
    >
      <p className="text-label text-muted">
        For someone who won’t use the app. You can add and split expenses for them.
      </p>
      <div>
        <label htmlFor="g-name" className="mb-1 block text-label font-medium">
          Name
        </label>
        <input
          id="g-name"
          className={input}
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="g-when" className="mb-1 block text-label font-medium">
          On the trip from
        </label>
        <input
          id="g-when"
          type="datetime-local"
          className={input}
          value={v}
          onChange={(e) => setV(e.target.value)}
        />
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" className={`${btn.primary} w-full`}>
        Add
      </button>
    </form>
  );
}

function MeForm({ m, onSave }: { m?: Member; onSave: (name: string, upi: string) => void }) {
  const [name, setName] = useState(m?.name ?? "");
  const [upi, setUpi] = useState(m?.upi ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setError("Enter your name.");
        if (upi && !isUpiId(upi.trim())) return setError("A UPI id looks like name@bank.");
        onSave(name.trim(), upi.trim());
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="me-name" className="mb-1 block text-label font-medium">
          Name
        </label>
        <input
          id="me-name"
          className={input}
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="me-upi" className="mb-1 block text-label font-medium">
          UPI id (optional)
        </label>
        <input
          id="me-upi"
          className={input}
          maxLength={60}
          value={upi}
          placeholder="name@okaxis"
          onChange={(e) => setUpi(e.target.value)}
          aria-describedby="upi-hint"
        />
        <p id="upi-hint" className="mt-1 text-caption text-muted">
          Friends who owe you get a one-tap “Pay with UPI” button.
        </p>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" className={`${btn.primary} w-full`}>
        Save
      </button>
    </form>
  );
}

/** "joined 7 Dec, 9:00 AM · left 9 Dec, 6:00 PM · back 10 Dec, 8:00 AM" */
function stayText(m: Member, tz: string): string {
  return m.intervals
    .map((iv, k) => {
      const start = (k ? "back " : "joined ") + formatWhen(iv.from, tz);
      return iv.to ? `${start} · left ${formatWhen(iv.to, tz)}` : start;
    })
    .join(" · ");
}
