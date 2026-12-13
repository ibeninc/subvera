"use client";

import { Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/app/AppContext";
import { Section } from "@/components/app/form";
import { RequireRole } from "@/components/app/guards";
import { Dialog, EmptyState } from "@/components/app/kit";
import { PageHeader, StatusPill, appButton, surface } from "@/components/app/ui";
import { ApiError, api } from "@/lib/api";
import { formatDate, type AddonRequest, type Standard } from "@/lib/data";

/*
 * Add-ons (GSC Rev02, owner's decision 5), for Subvera super admins: requests for the Project specifications
 * add-on and for more client specifications, which company has which client, and the client specifications
 * Subvera has loaded. Buying the add-on happens outside the app; granting it here turns it on.
 */

type Overview = {
  requests: AddonRequest[];
  grants: { id: number; client: string; organisation: { id: number; name: string }; grantedAt: string }[];
  organisations: { id: number; name: string }[];
  specifications: Standard[];
};

const input =
  "mt-2 h-10 w-full rounded-[9px] bg-white px-3 text-[14px] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none placeholder:text-fg-subtle hover:ring-navy/25 focus:ring-2 focus:ring-teal";

export function AddonsAdmin() {
  return (
    <RequireRole role="superadmin">
      <AddonsPage />
    </RequireRole>
  );
}

function AddonsPage() {
  const { refresh, toast } = useApp();
  const [data, setData] = useState<Overview | null>(null);
  const [orgId, setOrgId] = useState("");
  const [client, setClient] = useState("");
  const [revoking, setRevoking] = useState<Overview["grants"][number] | null>(null);
  const clientInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>("/admin/addons"));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Add-ons couldn’t be loaded.", "error");
    }
  }, [toast]);

  useEffect(() => {
    // Fetch once on arrival; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      toast(message);
      await Promise.all([load(), refresh()]);
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn’t work. Try again.", "error");
      return false;
    }
  }

  const clients = [...new Set([...(data?.specifications.map((s) => s.owner) ?? []), ...(data?.grants.map((g) => g.client) ?? [])])].sort();
  const open = data?.requests.filter((r) => !r.doneAt) ?? [];
  const done = data?.requests.filter((r) => r.doneAt).slice(0, 10) ?? [];

  return (
    <>
      <PageHeader
        crumb="Subvera admin"
        title="Add-ons"
        meta="Requests for the Project specifications add-on and for more client specifications. Granting a client turns the add-on on for that company: its admins can then choose the client in Project settings."
      />
      <div className="flex max-w-[1100px] flex-col gap-5 p-6 max-md:p-4">
        <Section title="Requests" subtitle={open.length ? `${open.length} waiting` : "Nothing waiting"}>
          {!data ? (
            <p className="text-[14px] text-fg-muted">Loading</p>
          ) : open.length === 0 && done.length === 0 ? (
            <p className="text-[14px] text-fg-muted">No requests yet.</p>
          ) : (
            <ul className="-my-2 divide-y divide-hairline">
              {[...open, ...done].map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium">
                      {r.organisation.name}: {r.kind === "access" ? "Project specifications add-on" : `another ${r.client} specification`}
                    </p>
                    <p className="text-[13px] text-fg-muted">
                      {r.requestedBy.name} ({r.requestedBy.email}), {formatDate(r.requestedAt)}
                      {r.note && <> · “{r.note}”</>}
                    </p>
                  </div>
                  {r.doneAt ? (
                    <StatusPill tone="neutral">Done {formatDate(r.doneAt)}</StatusPill>
                  ) : (
                    <div className="flex gap-2">
                      {r.kind === "access" && (
                        <button type="button" onClick={() => {
                            setOrgId(String(r.organisation.id));
                            clientInput.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                            clientInput.current?.focus({ preventScroll: true });
                          }} className={appButton("outline", "h-9 px-3.5")}>
                          Grant a client
                        </button>
                      )}
                      <button type="button" onClick={() => run(() => api(`/admin/addons/requests/${r.id}/done`, { method: "POST" }), "Request marked done")} className={appButton("ghost", "h-9 px-3.5")}>
                        Mark done
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Companies with the add-on" subtitle="One row per company and client.">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const org = data?.organisations.find((o) => String(o.id) === orgId);
              if (await run(() => api("/admin/addons/grants", { method: "POST", json: { organisationId: Number(orgId), client: client.trim() } }), `${client.trim()} add-on on for ${org?.name}`)) {
                setClient("");
              }
            }}
            className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <label className="block">
              <span className="text-[14px] font-medium">Company</span>
              <select value={orgId} onChange={(e) => setOrgId(e.target.value)} className={input}>
                <option value="">Choose a company</option>
                {data?.organisations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[14px] font-medium">Client</span>
              <input ref={clientInput} value={client} onChange={(e) => setClient(e.target.value)} list="addon-clients" placeholder="For example, TotalEnergies" className={input} />
              <datalist id="addon-clients">
                {clients.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <button type="submit" disabled={!orgId || !client.trim()} className={appButton("primary", "h-10 px-4")}>
              Grant
            </button>
          </form>

          {data && data.grants.length > 0 && (
            <ul className={`mt-5 divide-y divide-hairline ${surface} shadow-none`}>
              {data.grants.map((g) => (
                <li key={g.id} className="flex items-center gap-4 px-4 py-3">
                  <span className="min-w-0 flex-1 text-[14px]">
                    <span className="font-medium">{g.organisation.name}</span>
                    <span className="text-fg-muted"> · {g.client} · since {formatDate(g.grantedAt)}</span>
                  </span>
                  <button type="button" onClick={() => setRevoking(g)} className={appButton("ghost", "h-8 px-3 text-high-fg")}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <SpecificationUpload clients={clients} specifications={data?.specifications ?? []} onUploaded={() => Promise.all([load(), refresh()]).then(() => undefined)} />
      </div>

      {revoking && (
        <Dialog
          title={`Remove the ${revoking.client} add-on from ${revoking.organisation.name}?`}
          onClose={() => setRevoking(null)}
          actions={
            <>
              <button type="button" onClick={() => setRevoking(null)} className={appButton("ghost", "h-9 px-3.5")}>
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const g = revoking;
                  setRevoking(null);
                  await run(() => api(`/admin/addons/grants/${g.id}`, { method: "DELETE" }), `${g.client} add-on removed`);
                }}
                className={appButton("primary", "h-9 px-3.5")}
              >
                Remove
              </button>
            </>
          }
        >
          <p>Their engineers won’t be able to tick {revoking.client} specifications in new reviews. Reviews already done keep them.</p>
        </Dialog>
      )}
    </>
  );
}

/** Load a client's specification as a check-list (the same clause-file format as the API standards). */
function SpecificationUpload({ clients, specifications, onUploaded }: { clients: string[]; specifications: Standard[]; onUploaded: () => Promise<void> }) {
  const { toast } = useApp();
  const [owner, setOwner] = useState("");
  const [standard, setStandard] = useState("");
  const [edition, setEdition] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function upload() {
    if (!file) return;
    setBusy(true);
    const form = new FormData();
    form.set("file", file);
    form.set("standard", standard.trim());
    form.set("edition", edition.trim());
    form.set("owner", owner.trim());
    try {
      await api("/standards/import", { method: "POST", form });
      toast(`${standard.trim()} loaded for ${owner.trim()}`);
      setStandard("");
      setEdition("");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await onUploaded();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The specification couldn’t be loaded.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Client specifications" subtitle="Loaded as check-lists in the clause-file format. Uploading the same number again replaces the old revision.">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[14px] font-medium">Client</span>
          <input value={owner} onChange={(e) => setOwner(e.target.value)} list="spec-clients" placeholder="For example, TotalEnergies" className={input} />
          <datalist id="spec-clients">
            {clients.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="text-[14px] font-medium">Specification number</span>
          <input value={standard} onChange={(e) => setStandard(e.target.value)} placeholder="For example, GS EP SUR 101" className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[14px] font-medium">Title and revision</span>
          <input value={edition} onChange={(e) => setEdition(e.target.value)} placeholder="For example, Umbilical design · Rev 03" className={input} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => fileInput.current?.click()} className={appButton("outline", "h-10 px-4")}>
          <Upload size={15} aria-hidden /> {file ? file.name : "Choose the clause file"}
        </button>
        <input ref={fileInput} type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button type="button" onClick={upload} disabled={busy || !file || !owner.trim() || !standard.trim() || !edition.trim()} className={appButton("primary", "h-10 px-4")}>
          Load specification
        </button>
      </div>

      {specifications.length > 0 ? (
        <ul className="mt-5 divide-y divide-hairline rounded-[10px] ring-1 ring-hairline">
          {specifications.map((s) => (
            <li key={s.id} className="flex items-center gap-4 px-4 py-2.5 text-[14px]">
              <span className="w-[140px] shrink-0 text-fg-muted">{s.owner}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{s.standard}</span> <span className="text-fg-muted">{s.edition}</span>
              </span>
              <span className="text-[13px] text-fg-subtle tabular-nums">{s.items} clauses</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No client specifications loaded" />
      )}
    </Section>
  );
}
