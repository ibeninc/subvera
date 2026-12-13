"use client";

import { FileText, Plus, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/components/app/AppContext";
import { RequireRole } from "@/components/app/guards";
import { Banner, Dialog, Drawer, StatTiles } from "@/components/app/kit";
import { Avatar, PageHeader, StatusPill, appButton, surface } from "@/components/app/ui";
import { ApiError, api, download } from "@/lib/api";
import { formatDate, longDate, type Licence, type LicenceDetail, type LicenceOverview } from "@/lib/data";

/*
 * Standard licences (GSC Rev02, mockups 4-10). Subvera only checks documents against standards the company
 * holds a valid licence for. Admins add each licence with its proof; Subvera verifies it before it can be used.
 */

const SEEN_KEY = "subvera.licences.seen";

export function Licences() {
  return (
    <RequireRole role="admin">
      <LicencesPage />
    </RequireRole>
  );
}

type Open = { kind: "add" } | { kind: "renew"; licence: Licence } | { kind: "resubmit"; licence: Licence } | { kind: "view"; id: number } | null;
type Notice = { tone: "success" | "error"; text: ReactNode } | null;

/** Licences Subvera checked since this admin last looked, so the page can say so once (mockups 7 and 8). */
function readSeen(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function markSeen(list: Licence[]) {
  try {
    const seen = readSeen();
    for (const l of list) if (l.checkedAt) seen[l.id] = l.checkedAt;
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {}
}

function LicencesPage() {
  const { refresh, toast } = useApp();
  const [data, setData] = useState<LicenceOverview | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const first = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await api<LicenceOverview>("/licences");
      setData(next);
      if (first.current) {
        first.current = false;
        // Say once what Subvera decided since this admin last looked.
        const seen = readSeen();
        const fresh = next.licences.filter((l) => l.checkedAt && seen[l.id] !== l.checkedAt && (l.status === "rejected" || l.status === "active" || l.status === "expiring"));
        const rejected = fresh.find((l) => l.status === "rejected");
        const verified = fresh.find((l) => l.status !== "rejected");
        if (rejected) setNotice({ tone: "error", text: <><strong>{rejected.standard} licence couldn’t be verified.</strong> See the reason in the table and resubmit.</> });
        else if (verified)
          setNotice({ tone: "success", text: <><strong>{verified.standard} licence verified.</strong> It’s active and can be used in reviews until {longDate(verified.expiresOn)}.</> });
        markSeen(next.licences);
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Licences couldn’t be loaded.", "error");
    }
  }, [toast]);

  useEffect(() => {
    // Fetch once on arrival; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /** After a change: the list, the sidebar badges and which standards are locked. */
  const changed = useCallback(async () => {
    await Promise.all([load(), refresh()]);
  }, [load, refresh]);

  const licences = data?.licences ?? [];
  const pendingRenewal = (l: Licence) => licences.some((x) => x.renewsId === l.id);
  const warnings = licences.filter((l) => (l.status === "expiring" || l.status === "expired") && !pendingRenewal(l));
  const counts = data?.counts;

  return (
    <>
      <PageHeader
        crumb="Company"
        title="Standard licences"
        meta="Subvera only checks documents against standards your company holds a valid licence for. Add each licence here. Subvera verifies it before it can be used."
        actions={
          <button type="button" onClick={() => setOpen({ kind: "add" })} className={appButton("primary", "h-10 px-4")} disabled={!data}>
            <Plus size={15} aria-hidden /> Add licence
          </button>
        }
      />
      <div className="flex max-w-[1240px] flex-col gap-4 p-6 max-md:p-4">
        {notice && (
          <Banner tone={notice.tone} onDismiss={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}
        {warnings.map((l) => (
          <Banner key={l.id} tone={l.status === "expired" ? "error" : "warning"}>
            <strong>{l.standard}</strong>{" "}
            {l.status === "expired"
              ? `licence expired on ${longDate(l.expiresOn)}. Renew it to use it in reviews again.`
              : `licence expires on ${longDate(l.expiresOn)}. Renew it to keep using it in reviews.`}
          </Banner>
        ))}

        {counts && (
          <StatTiles
            items={[
              { label: "Active", value: counts.active, dot: "bg-teal-dark" },
              { label: "Expiring soon", value: counts.expiring, dot: "bg-[#B45309]" },
              { label: "Expired", value: counts.expired, dot: "bg-high-fg" },
              { label: "Pending verification", value: counts.pending, dot: "bg-fg-subtle" },
              ...(counts.rejected > 0 ? [{ label: "Needs attention", value: counts.rejected, dot: "bg-high-fg" }] : []),
            ]}
          />
        )}

        {data && (
          <LicenceTable
            licences={licences}
            pendingRenewal={pendingRenewal}
            onView={(l) => setOpen({ kind: "view", id: l.id })}
            onRenew={(l) => setOpen({ kind: "renew", licence: l })}
            onResubmit={(l) => setOpen({ kind: "resubmit", licence: l })}
          />
        )}

        <p className="text-[13px] text-fg-muted">
          Admins get an email 60, 30 and 7 days before a licence expires. Expired standards can’t be ticked in new reviews or project defaults. Archived
          reviews stay available.
        </p>
      </div>

      {data && open && (open.kind === "add" || open.kind === "renew" || open.kind === "resubmit") && (
        <LicenceForm
          mode={open.kind}
          licence={open.kind === "add" ? null : open.licence}
          overview={data}
          onClose={() => setOpen(null)}
          onDone={async (l) => {
            setOpen(null);
            setNotice({ tone: "success", text: <><strong>{l.standard} licence submitted.</strong> Subvera will check it and email you once it’s verified. Until then, it can’t be used in reviews.</> });
            await changed();
          }}
        />
      )}
      {data && open?.kind === "view" && (
        <LicenceView
          id={open.id}
          overview={data}
          onClose={() => setOpen(null)}
          onRenew={(l) => setOpen({ kind: "renew", licence: l })}
          onChanged={changed}
          canRenew={(l) => (l.status === "active" || l.status === "expiring" || l.status === "expired") && !pendingRenewal(l)}
        />
      )}
    </>
  );
}

function statusPill(l: Licence) {
  switch (l.status) {
    case "active":
      return <StatusPill tone="teal">Active</StatusPill>;
    case "expiring":
      return <StatusPill tone="amber">Expiring soon</StatusPill>;
    case "expired":
      return <StatusPill tone="red">Expired</StatusPill>;
    case "pending":
      return <StatusPill tone="neutral">Pending verification</StatusPill>;
    case "rejected":
      return <StatusPill tone="red">Needs attention</StatusPill>;
  }
}

/** The quiet line under the status pill. */
function statusNote(l: Licence) {
  switch (l.status) {
    case "active":
      return l.checkedAt ? `Verified ${formatDate(l.checkedAt)}` : "Verified by Subvera";
    case "expiring":
      return l.daysLeft === 0 ? "Today" : `In ${l.daysLeft} day${l.daysLeft === 1 ? "" : "s"}`;
    case "expired":
      return `On ${longDate(l.expiresOn)}`;
    case "pending":
      return `Submitted ${formatDate(l.declaredAt).replace(/ \d{4}$/, "")} · Waiting for Subvera`;
    case "rejected":
      return `Checked ${formatDate(l.checkedAt)}`;
  }
}

function LicenceTable({
  licences,
  pendingRenewal,
  onView,
  onRenew,
  onResubmit,
}: {
  licences: Licence[];
  pendingRenewal: (l: Licence) => boolean;
  onView: (l: Licence) => void;
  onRenew: (l: Licence) => void;
  onResubmit: (l: Licence) => void;
}) {
  if (licences.length === 0) {
    return (
      <div className={`${surface} px-6 py-12 text-center`}>
        <p className="text-[15px] font-medium">No licences yet</p>
        <p className="mx-auto mt-1 max-w-[52ch] text-[14px] text-fg-muted">
          Add your company’s API 17E or API 17L1 licence with its certificate. Engineers can use a standard in reviews once Subvera has verified it.
        </p>
      </div>
    );
  }
  const cols = "lg:grid lg:grid-cols-[1.6fr_1fr_1.2fr_0.9fr_1.4fr_auto] lg:items-center lg:gap-4";
  return (
    <div className={`${surface} overflow-hidden`}>
      <div className={`hidden bg-mist/60 px-6 py-3 text-[13px] font-medium text-fg-muted ${cols}`}>
        <span>Standard</span>
        <span>Supplier</span>
        <span>Licence</span>
        <span>Expires</span>
        <span>Status</span>
        <span className="w-[96px]" />
      </div>
      <ul className="divide-y divide-hairline">
        {licences.map((l) => {
          const renewing = pendingRenewal(l);
          const action =
            l.status === "rejected" ? (
              <button type="button" onClick={() => onResubmit(l)} className={appButton("primary", "h-9 px-3.5")}>
                Resubmit
              </button>
            ) : (l.status === "expiring" || l.status === "expired") && !renewing ? (
              <button type="button" onClick={() => onRenew(l)} className={appButton("primary", "h-9 px-3.5")}>
                Renew
              </button>
            ) : (
              <button type="button" onClick={() => onView(l)} className={appButton("outline", "h-9 px-3.5")}>
                View
              </button>
            );
          const tint = l.status === "rejected" ? "border-l-[3px] border-high-fg bg-high-fg/[0.03]" : l.status === "pending" ? "border-l-[3px] border-teal bg-teal-tint/30" : "border-l-[3px] border-transparent";
          return (
            <li key={l.id} className={`px-6 py-4 max-md:px-4 ${tint}`}>
              <div className={`flex flex-col gap-2 ${cols}`}>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{l.standard}</p>
                  <p className="text-[13px] text-fg-muted">
                    {l.edition}
                    {l.renewal && " · Renewal"}
                  </p>
                </div>
                <p className="text-[14px] max-lg:text-fg-muted">
                  <span className="lg:hidden">Supplier: </span>
                  {l.supplier}
                </p>
                <div className="text-[14px]">
                  <p>{l.licenceType}</p>
                  <p className="text-[13px] text-fg-muted">{l.seatText}</p>
                </div>
                <p className="text-[14px]">
                  <span className="text-fg-muted lg:hidden">Expires </span>
                  {longDate(l.expiresOn)}
                </p>
                <div>
                  {statusPill(l)}
                  <p className={`mt-1 text-[12.5px] ${l.status === "rejected" ? "text-high-fg" : "text-fg-muted"}`}>{statusNote(l)}</p>
                </div>
                <div className="flex lg:w-[96px] lg:justify-end">{action}</div>
              </div>
              {l.status === "rejected" && l.reason && (
                <p className="mt-3 rounded-[10px] bg-high-fg/[0.07] px-4 py-3 text-[13.5px] text-high-fg">
                  <strong>Reason from Subvera:</strong> {l.reason}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const input =
  "mt-2 h-10 w-full rounded-[9px] bg-white px-3 text-[14px] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none transition-shadow placeholder:text-fg-subtle hover:ring-navy/25 focus:ring-2 focus:ring-teal disabled:bg-mist/60 disabled:text-fg-muted";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[14px] font-medium">{label}</span>
      {children}
    </label>
  );
}

/** "2027-02-01" for the day after a YYYY-MM-DD date. */
function dayAfter(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Add licence (mockup 5), Renew (mockup 10) and Resubmit after a rejection: one form. */
function LicenceForm({
  mode,
  licence,
  overview,
  onClose,
  onDone,
}: {
  mode: "add" | "renew" | "resubmit";
  licence: Licence | null;
  overview: LicenceOverview;
  onClose: () => void;
  onDone: (l: Licence) => void;
}) {
  const [standard, setStandard] = useState(licence?.standard ?? "");
  const [supplier, setSupplier] = useState(licence?.supplier ?? overview.suppliers[0]);
  const [type, setType] = useState<string>(licence?.licenceType ?? "Single user");
  const [number, setNumber] = useState(mode === "resubmit" ? (licence?.number ?? "") : "");
  const [seats, setSeats] = useState(licence?.seats ? String(licence.seats) : "");
  const [startsOn, setStartsOn] = useState(mode === "renew" && licence ? dayAfter(licence.expiresOn) : mode === "resubmit" ? (licence?.startsOn ?? "") : "");
  const [expiresOn, setExpiresOn] = useState(mode === "resubmit" ? (licence?.expiresOn ?? "") : "");
  const [proof, setProof] = useState<File | null>(null);
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const edition = overview.standards.find((s) => s.standard === standard)?.edition ?? licence?.edition ?? "";
  const enterprise = type === "Enterprise";
  const seatCount = type === "Single user" ? "1" : seats;
  const complete =
    standard && supplier && type && number.trim() && (enterprise || Number(seatCount) >= 1) && startsOn && expiresOn && expiresOn > startsOn && proof && declared;

  async function submit() {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("standard", standard);
    form.set("supplier", supplier);
    form.set("licenceType", type);
    form.set("number", number.trim());
    if (!enterprise) form.set("seats", seatCount);
    form.set("startsOn", startsOn);
    form.set("expiresOn", expiresOn);
    form.set("declared", "true");
    if (proof) form.set("proof", proof);
    if (mode === "renew" && licence) form.set("renewsId", String(licence.id));
    try {
      const { licence: saved } = await api<{ licence: Licence }>(mode === "resubmit" && licence ? `/licences/${licence.id}` : "/licences", {
        method: mode === "resubmit" ? "PUT" : "POST",
        form,
      });
      onDone(saved);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The licence couldn’t be submitted. Try again.");
      setBusy(false);
    }
  }

  const title = mode === "add" ? "Add licence" : mode === "renew" ? `Renew ${licence?.standard} licence` : `Resubmit ${licence?.standard} licence`;

  return (
    <Drawer
      title={title}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={appButton("ghost", "h-10 px-4")}>
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={!complete || busy} className={appButton("primary", "h-10 px-4")}>
            Submit for verification
          </button>
        </div>
      }
    >
      {mode === "renew" && licence && (
        <p className="mb-5 rounded-[10px] bg-mist px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
          Details are copied from your current licence, which {licence.status === "expired" ? "expired on" : "stays active until"} {longDate(licence.expiresOn)}. Enter the
          new licence number and dates, and upload the new certificate.
        </p>
      )}
      {mode === "resubmit" && licence?.reason && (
        <p className="mb-5 rounded-[10px] bg-high-fg/[0.07] px-4 py-3 text-[13.5px] text-high-fg">
          <strong>Reason from Subvera:</strong> {licence.reason}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Standard">
          <select value={standard} onChange={(e) => setStandard(e.target.value)} disabled={mode !== "add"} className={input}>
            <option value="" disabled>
              Choose a standard
            </option>
            {overview.standards.map((s) => (
              <option key={s.standard}>{s.standard}</option>
            ))}
          </select>
        </Field>
        <Field label="Edition">
          <input value={edition} readOnly disabled placeholder="Filled in from the standard" className={input} />
        </Field>
        <Field label="Supplier">
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={input}>
            {overview.suppliers.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Licence type">
          <select value={type} onChange={(e) => setType(e.target.value)} className={input}>
            {overview.licenceTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Licence or order number">
          <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={100} placeholder={mode === "renew" ? "New licence or order number" : ""} className={input} />
        </Field>
        <Field label="Number of seats">
          <input
            value={enterprise ? "All users" : seatCount}
            onChange={(e) => setSeats(e.target.value.replace(/\D/g, ""))}
            disabled={enterprise || type === "Single user"}
            inputMode="numeric"
            className={input}
          />
        </Field>
        <Field label="Start date">
          <input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={input} />
        </Field>
        <Field label="Expiry date">
          <input type="date" value={expiresOn} min={startsOn || undefined} onChange={(e) => setExpiresOn(e.target.value)} className={input} />
        </Field>
      </div>

      <div className="mt-5">
        <p className="text-[14px] font-medium">Proof of licence</p>
        <p className="mt-0.5 text-[13px] text-fg-subtle">A licence certificate or invoice showing your company name, the edition and the expiry date.</p>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-navy/20 bg-mist/50 px-4 py-4 text-[14px] font-medium transition-colors hover:border-navy/35"
        >
          {proof ? (
            <>
              <FileText size={16} aria-hidden /> <span className="truncate">{proof.name}</span>
            </>
          ) : (
            <>
              <Upload size={15} aria-hidden /> {mode === "add" ? "Choose file" : "Upload the new certificate"}
            </>
          )}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > 10 * 1024 * 1024) {
              setError("The proof file is larger than 10 MB.");
              return;
            }
            setError(null);
            setProof(f);
          }}
        />
      </div>

      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-[10px] px-4 py-3.5 text-[14px] ring-1 ring-edge">
        <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-navy" />
        <span>I confirm my company holds a valid licence for this edition. My name and today’s date are recorded with this confirmation.</span>
      </label>

      {error && (
        <p role="alert" className="mt-4 text-[13.5px] font-medium text-high-fg">
          {error}
        </p>
      )}
    </Drawer>
  );
}

/** The View drawer (mockup 9): details, proof, seats, history, and Remove / Renew. */
function LicenceView({
  id,
  overview,
  onClose,
  onRenew,
  onChanged,
  canRenew,
}: {
  id: number;
  overview: LicenceOverview;
  onClose: () => void;
  onRenew: (l: Licence) => void;
  onChanged: () => Promise<void>;
  canRenew: (l: Licence) => boolean;
}) {
  const { toast } = useApp();
  const [licence, setLicence] = useState<LicenceDetail | null>(null);
  const [managing, setManaging] = useState<number[] | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ licence: LicenceDetail }>(`/licences/${id}`)
      .then((r) => setLicence(r.licence))
      .catch((e) => toast(e instanceof ApiError ? e.message : "The licence couldn’t be loaded.", "error"));
  }, [id, toast]);

  async function saveSeats() {
    if (!managing) return;
    setBusy(true);
    try {
      const r = await api<{ licence: LicenceDetail }>(`/licences/${id}/seats`, { method: "PUT", json: { userIds: managing } });
      setLicence(r.licence);
      setManaging(null);
      toast("Seats saved");
      await onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The seats couldn’t be saved.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/licences/${id}`, { method: "DELETE" });
      toast(`${licence?.standard} licence removed`);
      onClose();
      await onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The licence couldn’t be removed.", "error");
      setBusy(false);
    }
  }

  const verifiedLine = licence?.checkedAt ? `Subvera, ${formatDate(licence.checkedAt)}` : licence?.status === "pending" ? "Waiting for Subvera" : "Subvera";
  const rows: [string, ReactNode][] = licence
    ? [
        ["Supplier", licence.supplier],
        ["Licence type", `${licence.licenceType}${licence.seats ? ` · ${licence.seatText}` : ""}`],
        ["Licence number", licence.number],
        ["Valid", `${longDate(licence.startsOn)} to ${longDate(licence.expiresOn)}`],
        ["Declared", `${licence.declaredBy}, ${formatDate(licence.declaredAt)}`],
        [licence.status === "rejected" ? "Checked" : "Verified", verifiedLine],
      ]
    : [];

  return (
    <Drawer
      title={licence ? `${licence.standard} licence` : "Licence"}
      subtitle={
        licence && (
          <>
            <span className="block">{licence.edition}</span>
            <span className="mt-2 inline-block">{statusPill(licence)}</span>
          </>
        )
      }
      onClose={onClose}
      footer={
        licence && (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRemoving(true)}
                className={appButton("outline", "h-10 px-4 text-high-fg ring-high-fg/40 hover:bg-high-fg/[0.05] hover:ring-high-fg/60")}
              >
                Remove licence
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className={appButton("ghost", "h-10 px-4")}>
                  Close
                </button>
                {canRenew(licence) && (
                  <button type="button" onClick={() => onRenew(licence)} className={appButton("primary", "h-10 px-4")}>
                    Renew
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2.5 text-[12.5px] text-fg-subtle">
              Removing a licence stops engineers using {licence.standard} in new reviews. Archived reviews stay available.
            </p>
          </>
        )
      }
    >
      {!licence ? (
        <p className="text-[14px] text-fg-muted">Loading the licence</p>
      ) : (
        <>
          <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[14px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-fg-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {licence.reason && (
            <p className="mt-4 rounded-[10px] bg-high-fg/[0.07] px-4 py-3 text-[13.5px] text-high-fg">
              <strong>Reason from Subvera:</strong> {licence.reason}
            </p>
          )}

          <h3 className="mt-7 text-[14px] font-semibold">Proof of licence</h3>
          {licence.proofName ? (
            <div className="mt-2.5 flex items-center gap-3 rounded-[10px] px-4 py-3 ring-1 ring-edge">
              <FileText size={18} className="shrink-0 text-fg-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{licence.proofName}</span>
              <button
                type="button"
                onClick={() => download(`/licences/${licence.id}/proof`, licence.proofName ?? "proof").catch(() => toast("The file couldn’t be opened.", "error"))}
                className="text-[14px] font-medium underline underline-offset-4 hover:no-underline"
              >
                Open
              </button>
            </div>
          ) : (
            <p className="mt-2 text-[13.5px] text-fg-muted">No file: Subvera added this licence after checking it directly.</p>
          )}

          {licence.licenceType !== "Enterprise" && (
            <>
              <div className="mt-7 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold">
                  Seats · {licence.seatsUsed} of {licence.seats} used
                </h3>
                {!managing && (
                  <button type="button" onClick={() => setManaging(licence.seatHolders.map((s) => s.id))} className="text-[14px] font-medium underline underline-offset-4 hover:no-underline">
                    Manage seats
                  </button>
                )}
              </div>
              {managing ? (
                <div className="mt-3">
                  <p className="text-[13px] text-fg-muted">
                    Tick who can use {licence.standard}, up to {licence.seats}. {managing.length} of {licence.seats} chosen.
                  </p>
                  <ul className="mt-2.5 flex flex-col gap-1">
                    {overview.people.map((p) => {
                      const on = managing.includes(p.id);
                      const full = !on && managing.length >= (licence.seats ?? 0);
                      return (
                        <li key={p.id}>
                          <label className={`flex items-center gap-3 rounded-[8px] px-2 py-1.5 text-[14px] ${full ? "text-fg-subtle" : "cursor-pointer hover:bg-mist/60"}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={full}
                              onChange={() => setManaging((m) => (m ? (on ? m.filter((x) => x !== p.id) : [...m, p.id]) : m))}
                              className="size-4 accent-navy"
                            />
                            <Avatar person={p} size={26} />
                            <span className="min-w-0 flex-1 truncate">
                              {p.name}
                              {p.invited && <span className="text-fg-subtle"> · Invited</span>}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={saveSeats} disabled={busy} className={appButton("primary", "h-9 px-3.5")}>
                      Save seats
                    </button>
                    <button type="button" onClick={() => setManaging(null)} className={appButton("ghost", "h-9 px-3.5")}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : licence.seatHolders.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-2.5">
                  {licence.seatHolders.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 text-[14px]">
                      <Avatar person={s} size={28} />
                      {s.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13.5px] text-fg-muted">Nobody holds a seat yet, so nobody can use {licence.standard}. Use Manage seats.</p>
              )}
            </>
          )}

          <h3 className="mt-7 text-[14px] font-semibold">History</h3>
          <ul className="mt-2.5 flex flex-col gap-2">
            {licence.history.map((h, i) => (
              <li key={i} className="flex items-center gap-2.5 text-[13.5px] text-fg-muted">
                <span className="size-1.5 shrink-0 rounded-full bg-fg-subtle" aria-hidden />
                {formatDate(h.when)} · {h.action}
                {h.by && ` by ${h.by}`}
              </li>
            ))}
            {licence.history.length === 0 && <li className="text-[13.5px] text-fg-muted">Added by Subvera.</li>}
          </ul>
        </>
      )}

      {removing && licence && (
        <Dialog
          title={`Remove the ${licence.standard} licence?`}
          onClose={() => setRemoving(false)}
          actions={
            <>
              <button type="button" onClick={() => setRemoving(false)} className={appButton("ghost", "h-9 px-3.5")}>
                Cancel
              </button>
              <button type="button" onClick={remove} disabled={busy} className={appButton("primary", "h-9 px-3.5")}>
                Remove licence
              </button>
            </>
          }
        >
          <p>Engineers won’t be able to tick {licence.standard} in new reviews. Reviews already done, and archived reports, stay available.</p>
        </Dialog>
      )}
    </Drawer>
  );
}
