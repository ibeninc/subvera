"use client";

import { FileText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/app/AppContext";
import { RequireRole } from "@/components/app/guards";
import { Drawer, EmptyState, FilterTabs } from "@/components/app/kit";
import { PageHeader, StatusPill, appButton, surface } from "@/components/app/ui";
import { ApiError, api, download } from "@/lib/api";
import { formatDate, longDate, type SubmittedLicence } from "@/lib/data";

/*
 * Licence verification (GSC Rev02, mockups 11-12), for Subvera super admins. Each submitted licence is
 * checked against its proof before the company can use the standard. Companies are emailed either way.
 */

type Tab = "to-check" | "verified" | "rejected";
type Counts = Record<Tab, number>;
const CHECKS = ["company", "edition", "dates", "typeAndSeats"] as const;

export function LicenceVerification() {
  return (
    <RequireRole role="superadmin">
      <VerificationPage />
    </RequireRole>
  );
}

function VerificationPage() {
  const { refresh, toast } = useApp();
  const [tab, setTab] = useState<Tab>("to-check");
  const [list, setList] = useState<SubmittedLicence[] | null>(null);
  const [counts, setCounts] = useState<Counts>({ "to-check": 0, verified: 0, rejected: 0 });
  const [checking, setChecking] = useState<SubmittedLicence | null>(null);

  const load = useCallback(
    async (which: Tab) => {
      try {
        const r = await api<{ licences: SubmittedLicence[]; counts: Counts }>(`/admin/licences?tab=${which}`);
        setList(r.licences);
        setCounts(r.counts);
      } catch (e) {
        toast(e instanceof ApiError ? e.message : "Licences couldn’t be loaded.", "error");
      }
    },
    [toast],
  );

  useEffect(() => {
    // Fetch on arrival and when the tab changes; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(tab);
  }, [tab, load]);

  return (
    <>
      <PageHeader
        crumb="Subvera admin"
        title="Licence verification"
        meta="Check each submitted licence against its proof before customers can use the standard in reviews. Customers are emailed when you verify or reject."
      />
      <div className="flex max-w-[1240px] flex-col gap-4 p-6 max-md:p-4">
        <div className="self-start max-sm:self-stretch">
          <FilterTabs
            label="Licences"
            value={tab}
            onChange={setTab}
            options={[
              { key: "to-check", label: "To check", count: counts["to-check"] },
              { key: "verified", label: "Verified", count: counts.verified },
              { key: "rejected", label: "Rejected", count: counts.rejected },
            ]}
          />
        </div>

        <div className={`${surface} overflow-hidden`}>
          <div className="hidden grid-cols-[1.3fr_1.6fr_0.9fr_0.9fr_0.8fr_auto] gap-4 bg-mist/60 px-6 py-3 text-[13px] font-medium text-fg-muted lg:grid">
            <span>Company</span>
            <span>Standard</span>
            <span>Expires</span>
            <span>{tab === "to-check" ? "Submitted" : "Checked"}</span>
            <span>Status</span>
            <span className="w-[80px]" />
          </div>
          {list === null ? (
            <p className="px-6 py-6 text-[14px] text-fg-muted">Loading</p>
          ) : list.length === 0 ? (
            <EmptyState title={tab === "to-check" ? "Nothing to check" : tab === "verified" ? "Nothing verified yet" : "Nothing rejected"}>
              {tab === "to-check" ? "New and renewed licences appear here when a company submits them." : null}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-hairline">
              {list.map((l) => (
                <li key={l.id} className="grid gap-2 px-6 py-4 max-md:px-4 lg:grid-cols-[1.3fr_1.6fr_0.9fr_0.9fr_0.8fr_auto] lg:items-center lg:gap-4">
                  <div>
                    <p className="text-[15px] font-semibold">{l.company.name}</p>
                    <p className="text-[13px] text-fg-muted">{l.submittedBy}</p>
                  </div>
                  <div>
                    <p className="text-[15px] font-semibold">{l.standard}</p>
                    <p className="text-[13px] text-fg-muted">
                      {l.edition}
                      {l.renewal && " · Renewal"}
                    </p>
                  </div>
                  <p className="text-[14px]">
                    <span className="text-fg-muted lg:hidden">Expires </span>
                    {longDate(l.expiresOn)}
                  </p>
                  <p className="text-[14px]">
                    <span className="text-fg-muted lg:hidden">{tab === "to-check" ? "Submitted " : "Checked "}</span>
                    {formatDate(tab === "to-check" ? l.submittedAt : l.checkedAt)}
                  </p>
                  <span>
                    {tab === "to-check" ? (
                      <StatusPill tone="neutral">To check</StatusPill>
                    ) : tab === "verified" ? (
                      <StatusPill tone="teal">Verified</StatusPill>
                    ) : (
                      <StatusPill tone="red">Rejected</StatusPill>
                    )}
                  </span>
                  <div className="flex lg:w-[80px] lg:justify-end">
                    <button
                      type="button"
                      onClick={() => setChecking(l)}
                      className={appButton(tab === "to-check" ? "primary" : "outline", "h-9 px-3.5")}
                    >
                      {tab === "to-check" ? "Check" : "View"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {checking && (
        <CheckDrawer
          licence={checking}
          onClose={() => setChecking(null)}
          onDone={async (message) => {
            setChecking(null);
            toast(message);
            await Promise.all([load(tab), refresh()]);
          }}
        />
      )}
    </>
  );
}

/** The Check drawer (mockup 12): details, the proof, four checks, then Verify or Reject with a reason. */
function CheckDrawer({ licence, onClose, onDone }: { licence: SubmittedLicence; onClose: () => void; onDone: (message: string) => void }) {
  const { toast } = useApp();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const open = licence.status === "pending";
  const all = CHECKS.every((c) => ticked[c]);

  const seats = licence.licenceType === "Enterprise" ? "all users" : `${licence.seats} ${licence.seats === 1 ? "seat" : "seats"}`;
  const labels: Record<(typeof CHECKS)[number], string> = {
    company: `Company name matches ${licence.company.name}`,
    edition: `Edition matches ${licence.edition}`,
    dates: `Dates match ${longDate(licence.startsOn)} to ${longDate(licence.expiresOn)}`,
    typeAndSeats: `Licence type and seats match (${licence.licenceType}, ${seats})`,
  };

  async function act(kind: "verify" | "reject") {
    setBusy(true);
    try {
      await api(`/admin/licences/${licence.id}/${kind}`, {
        method: "POST",
        json: kind === "verify" ? { checks: Object.fromEntries(CHECKS.map((c) => [c, Boolean(ticked[c])])) } : { reason },
      });
      onDone(kind === "verify" ? `${licence.company.name}’s ${licence.standard} licence verified` : `${licence.company.name}’s ${licence.standard} licence rejected`);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn’t work. Try again.", "error");
      setBusy(false);
    }
  }

  const rows: [string, string][] = [
    ["Edition", `${licence.edition}${licence.renewal ? " · Renewal" : ""}`],
    ["Supplier", licence.supplier],
    ["Licence type", licence.licenceType === "Enterprise" ? "Enterprise" : `${licence.licenceType} · ${seats}`],
    ["Licence number", licence.number],
    ["Valid", `${longDate(licence.startsOn)} to ${longDate(licence.expiresOn)}`],
    ["Declared by", `${licence.declaredBy}, ${formatDate(licence.declaredAt)}`],
  ];

  return (
    <Drawer
      title={`${licence.standard} licence`}
      subtitle={licence.company.name}
      onClose={onClose}
      footer={
        open &&
        (rejecting ? (
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setRejecting(false)} className={appButton("ghost", "h-10 px-4")}>
              Back
            </button>
            <button type="button" onClick={() => act("reject")} disabled={busy || !reason.trim()} className={appButton("primary", "h-10 px-4 bg-high-fg hover:bg-high-fg/90")}>
              Reject licence
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-fg-subtle max-sm:w-full">{all ? "Every check is ticked." : "Tick every check to verify."}</p>
            <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
              <button
                type="button"
                onClick={() => setRejecting(true)}
                className={appButton("outline", "h-10 px-4 text-high-fg ring-high-fg/40 hover:bg-high-fg/[0.05] hover:ring-high-fg/60")}
              >
                Reject
              </button>
              <button type="button" onClick={() => act("verify")} disabled={!all || busy} className={appButton("primary", "h-10 px-4")}>
                Verify licence
              </button>
            </div>
          </div>
        ))
      }
    >
      <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[14px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-7 text-[14px] font-semibold">Proof of licence</h3>
      {licence.proofName ? (
        <div className="mt-2.5 flex items-center gap-3 rounded-[10px] px-4 py-3 ring-1 ring-edge">
          <FileText size={18} className="shrink-0 text-fg-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{licence.proofName}</span>
          <button
            type="button"
            onClick={() => download(`/admin/licences/${licence.id}/proof`, licence.proofName ?? "proof").catch(() => toast("The file couldn’t be opened.", "error"))}
            className="text-[14px] font-medium underline underline-offset-4 hover:no-underline"
          >
            Open
          </button>
        </div>
      ) : (
        <p className="mt-2 text-[13.5px] text-fg-muted">No file: added from the command line.</p>
      )}

      {open ? (
        rejecting ? (
          <label className="mt-7 block">
            <span className="text-[14px] font-semibold">Reason</span>
            <span className="mt-0.5 block text-[13px] text-fg-subtle">The company sees this under the licence, so say what to fix.</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="For example, the licence certificate doesn’t show the edition. Upload a certificate that shows “Second Edition (June 2021)”, then resubmit."
              className="mt-2 w-full rounded-[9px] bg-white px-3 py-2 text-[14px] ring-1 ring-edge outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-teal"
            />
          </label>
        ) : (
          <>
            <h3 className="mt-7 text-[14px] font-semibold">Checks against the proof</h3>
            <ul className="mt-2.5 flex flex-col gap-2">
              {CHECKS.map((c) => (
                <li key={c}>
                  <label className="flex cursor-pointer items-center gap-3 text-[14px]">
                    <input type="checkbox" checked={Boolean(ticked[c])} onChange={(e) => setTicked((t) => ({ ...t, [c]: e.target.checked }))} className="size-4 accent-navy" />
                    {labels[c]}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )
      ) : (
        <p className="mt-7 rounded-[10px] bg-mist px-4 py-3 text-[13.5px] text-fg-muted">
          {licence.status === "rejected" ? (
            <>
              <strong className="text-navy">Rejected {formatDate(licence.checkedAt)}.</strong> {licence.reason}
            </>
          ) : (
            <>Verified {formatDate(licence.checkedAt)}.</>
          )}
        </p>
      )}
    </Drawer>
  );
}
