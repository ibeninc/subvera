"use client";

import { Check, Lock, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toggle, useApp } from "@/components/app/AppContext";
import { Group, OptionTile, Select } from "@/components/app/form";
import { RequireRole } from "@/components/app/guards";
import { Dialog } from "@/components/app/kit";
import { PageHeader, appButton, surface } from "@/components/app/ui";
import { ApiError, api } from "@/lib/api";
import { formatDate, type AddonState, type Project, type Standard } from "@/lib/data";

/*
 * Project settings (GSC Rev02, mockups 1-3), for company admins. The basic licence covers the industry
 * standards; client specifications come with the Project specifications add-on, bought per client.
 */

const field =
  "mt-2.5 h-10 w-full rounded-[9px] bg-white px-3 text-[14px] placeholder:text-fg-subtle shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none transition-shadow hover:ring-navy/25 focus:ring-2 focus:ring-teal";

const NO_CLIENT = "Choose a client";

export function SettingsPage() {
  const { project } = useApp();
  return (
    <RequireRole role="admin">
      {/* Keyed by project, so switching projects starts the form from that project's settings. */}
      <SettingsForm key={project.id} project={project} />
    </RequireRole>
  );
}

function SettingsForm({ project }: { project: Project }) {
  const { standards, updateProject, toast } = useApp();
  const [name, setName] = useState(project.name);
  const [number, setNumber] = useState(project.number ?? "");
  const [client, setClient] = useState<string | null>(project.operator);
  const [defaults, setDefaults] = useState(project.standards);
  const [saving, setSaving] = useState(false);
  const [addon, setAddon] = useState<AddonState | null>(null);

  const loadAddon = useCallback(async () => {
    try {
      setAddon(await api<AddonState>("/addons"));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The add-on couldn’t be loaded.", "error");
    }
  }, [toast]);

  useEffect(() => {
    // Fetch once on arrival; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAddon();
  }, [loadAddon]);

  const industry = standards.filter((s) => s.owner === "Industry");
  // Until the add-on state loads, a project with a client must have it, so the heading doesn't flicker.
  const hasAddon = addon ? addon.clients.length > 0 : Boolean(project.operator);
  const specs = client ? standards.filter((s) => s.owner === client) : [];
  const dirty =
    name.trim() !== project.name ||
    (number.trim() || null) !== project.number ||
    client !== project.operator ||
    defaults.join("|") !== project.standards.join("|");

  function pickClient(value: string) {
    const next = value === NO_CLIENT ? null : value;
    setClient(next);
    // Keep the industry standards that were ticked; the old client's specifications go.
    setDefaults((d) => d.filter((s) => industry.some((i) => i.standard === s)));
  }

  return (
    <>
      <PageHeader crumb="Company" title="Project settings" />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          if (await updateProject({ name: name.trim() || project.name, number: number.trim() || null, operator: client, standards: defaults })) {
            toast("Settings saved");
          }
          setSaving(false);
        }}
        className="flex max-w-[1000px] flex-col gap-5 p-6 max-md:p-4"
      >
        <section className={`${surface} px-6 py-5 max-md:px-4`}>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="text-[14px] font-medium">Project name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-[14px] font-medium">Project number</span>
              <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={100} placeholder="For example, A000" className={field} />
            </label>
          </div>
          <p className="mt-3 text-[13px] text-fg-muted">The project name and number are shown on Subvera findings reports and comment sheets.</p>
        </section>

        <section className={surface}>
          <div className="border-b border-hairline px-6 py-4 max-md:px-4">
            <h3 className="font-sans text-[15px] font-semibold tracking-normal">{hasAddon ? "Standards and specifications" : "Industry standards"}</h3>
            <p className="mt-0.5 text-[13px] text-fg-muted">
              {hasAddon ? "Ticked items" : "Ticked standards"} are project defaults and are added to every new review automatically. Engineers can still
              change them for each review.
            </p>
          </div>
          <div className="px-6 py-5 max-md:px-4">
            <Group title="Industry standards" columns={2}>
              {industry.map((s) => (
                <OptionTile
                  key={s.id}
                  label={s.standard}
                  description={s.edition}
                  checked={defaults.includes(s.standard) && !s.companyLockedReason}
                  disabled={Boolean(s.companyLockedReason)}
                  note={s.companyLockedReason}
                  onChange={() => setDefaults((d) => toggle(d, s.standard))}
                />
              ))}
            </Group>

            {addon === null ? null : hasAddon ? (
              <ClientSpecifications
                clients={addon.clients}
                client={client}
                onClient={pickClient}
                specs={specs}
                defaults={defaults}
                onToggle={(name) => setDefaults((d) => toggle(d, name))}
                pending={addon.specificationRequests.filter((r) => r.client === client).length}
                onRequested={loadAddon}
              />
            ) : (
              <AddonCard requestedAt={addon.accessRequest?.requestedAt ?? null} onRequested={setAddon} />
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[13px] text-fg-muted">Changes apply to new reviews. Reviews already started keep their standards.</p>
          <button type="submit" disabled={!dirty || saving} className={appButton("primary", "h-10 px-4")}>
            Save changes
          </button>
        </div>
      </form>
    </>
  );
}

/** The locked add-on (mockups 1 and 2): Request access, then the date it was sent. */
function AddonCard({ requestedAt, onRequested }: { requestedAt: string | null; onRequested: (s: AddonState) => void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);

  async function request() {
    setBusy(true);
    try {
      onRequested(await api<AddonState>("/addons/requests", { method: "POST", json: { kind: "access" } }));
      toast("Request sent to Subvera");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The request couldn’t be sent. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 flex gap-4 rounded-[12px] border border-dashed border-teal/60 bg-teal-tint/40 px-5 py-5 max-sm:flex-col">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-teal-dark ring-1 ring-teal/40" aria-hidden>
        <Lock size={17} />
      </span>
      <div className="min-w-0">
        <span className="inline-block rounded-[6px] bg-white px-2 py-0.5 text-[12px] font-semibold text-teal-dark ring-1 ring-teal/40">Add-on</span>
        <h4 className="mt-2 text-[16px] font-semibold">Project specifications</h4>
        <p className="mt-1 text-[14px] text-fg-muted">Choose the client for this project and check documents against their specifications.</p>
        {requestedAt ? (
          <p className="mt-3 flex items-start gap-2 text-[14px] font-medium text-teal-dark">
            <Check size={15} strokeWidth={2.5} className="mt-[3px] shrink-0" aria-hidden />
            Request sent on {formatDate(requestedAt)}. Subvera will contact your company admin.
          </p>
        ) : (
          <button type="button" onClick={request} disabled={busy} className={appButton("primary", "mt-4 h-10 px-4")}>
            Request access
          </button>
        )}
      </div>
    </div>
  );
}

/** With the add-on (mockup 3): the project's client and that client's specifications as defaults. */
function ClientSpecifications({
  clients,
  client,
  onClient,
  specs,
  defaults,
  onToggle,
  pending,
  onRequested,
}: {
  clients: string[];
  client: string | null;
  onClient: (value: string) => void;
  specs: Standard[];
  defaults: string[];
  onToggle: (name: string) => void;
  pending: number;
  onRequested: () => void;
}) {
  const { toast } = useApp();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      await api("/addons/requests", { method: "POST", json: { kind: "specification", client, note } });
      setAsking(false);
      setNote("");
      onRequested();
      toast("Request sent to Subvera");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The request couldn’t be sent. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border-t border-hairline pt-5">
      <p className="text-[14px] font-medium">Client specifications</p>
      <div className="mt-3 max-w-[360px]">
        <Select
          label="Client"
          hint="Choose the client to show their specifications below"
          value={client ?? NO_CLIENT}
          options={client ? clients : [NO_CLIENT, ...clients]}
          onChange={onClient}
        />
      </div>
      {client && (
        <>
          <p className="mt-5 text-[13px] text-fg-muted">{client} specifications</p>
          {specs.length > 0 ? (
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {specs.map((s) => (
                <OptionTile key={s.id} label={s.standard} description={s.edition} checked={defaults.includes(s.standard)} onChange={() => onToggle(s.standard)} />
              ))}
            </div>
          ) : (
            <p className="mt-2.5 rounded-[10px] bg-mist/60 px-4 py-3 text-[13.5px] text-fg-muted">
              No {client} specifications are loaded yet. Ask Subvera to add the ones this project needs.
            </p>
          )}
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium underline underline-offset-4 hover:no-underline"
          >
            <Plus size={15} aria-hidden /> Add {client} specification
          </button>
          {pending > 0 && (
            <p className="mt-2 text-[13px] text-fg-muted">
              {pending === 1 ? "One request is" : `${pending} requests are`} with Subvera. They’ll appear here once loaded.
            </p>
          )}
        </>
      )}

      {asking && client && (
        <Dialog
          title={`Ask for a ${client} specification`}
          onClose={() => setAsking(false)}
          actions={
            <>
              <button type="button" onClick={() => setAsking(false)} className={appButton("ghost", "h-9 px-3.5")}>
                Cancel
              </button>
              <button type="button" onClick={ask} disabled={busy || !note.trim()} className={appButton("primary", "h-9 px-3.5")}>
                Send request
              </button>
            </>
          }
        >
          <p>Subvera adds client specifications for you. Say which one you need, with its number and revision.</p>
          <label className="mt-4 block">
            <span className="text-[14px] font-medium text-navy">Specification</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="For example, GS EP SUR 202 Rev 04, umbilical design"
              className="mt-2 w-full rounded-[9px] bg-white px-3 py-2 text-[14px] text-navy ring-1 ring-edge outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-teal"
            />
          </label>
        </Dialog>
      )}
    </div>
  );
}
