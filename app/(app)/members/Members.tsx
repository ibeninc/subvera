"use client";

import { UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app/AppContext";
import { RequireRole } from "@/components/app/guards";
import { Banner, Dialog, Drawer, SearchField } from "@/components/app/kit";
import { Avatar, PageHeader, appButton, surface } from "@/components/app/ui";
import { ApiError, api } from "@/lib/api";
import { SEATS, formatDate, type Member, type Project } from "@/lib/data";

/*
 * Members (GSC Rev02, mockups 14-16), for company admins: who works on which project (up to 5 engineers
 * each), everyone in the company, and email invites. An invited person takes their seats straight away.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Members() {
  return (
    <RequireRole role="admin">
      <MembersPage />
    </RequireRole>
  );
}

function MembersPage() {
  const { me, projects, project: current, refresh, toast } = useApp();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [selected, setSelected] = useState(current.id);
  const [inviting, setInviting] = useState(false);
  const [sent, setSent] = useState<Member | null>(null);
  const [q, setQ] = useState("");
  const [removing, setRemoving] = useState<{ member: Member; project: Project } | null>(null);
  const [cancelling, setCancelling] = useState<Member | null>(null);

  const load = useCallback(async () => {
    try {
      setMembers((await api<{ members: Member[] }>("/members")).members);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Members couldn’t be loaded.", "error");
    }
  }, [toast]);

  useEffect(() => {
    // Fetch once on arrival; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /** After any change: the people list and the projects (seat counts) in the app. */
  const changed = useCallback(() => Promise.all([load(), refresh()]).then(() => undefined), [load, refresh]);

  async function run(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      toast(message);
      await changed();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn’t work. Try again.", "error");
    }
  }

  const project = projects.find((p) => p.id === selected) ?? projects[0];
  const byId = useMemo(() => new Map((members ?? []).map((m) => [m.id, m])), [members]);
  const onProject = project.members.map((id) => byId.get(id)).filter((m): m is Member => Boolean(m));
  const free = Math.max(0, SEATS - project.members.length);
  const candidates = (members ?? []).filter((m) => !project.members.includes(m.id));
  const projectName = (id: number) => projects.find((p) => p.id === id)?.name ?? "";

  const needle = q.trim().toLowerCase();
  const shown = (members ?? []).filter(
    (m) => !needle || m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle) || m.projects.some((id) => projectName(id).toLowerCase().includes(needle)),
  );

  return (
    <>
      <PageHeader
        crumb="Company"
        title="Members"
        meta={`Invite people to your company, then choose which projects each engineer works on. Each project has up to ${SEATS} engineers.`}
        actions={
          <button type="button" onClick={() => setInviting(true)} className={appButton("primary", "h-10 px-4")} disabled={!members}>
            <UserPlus size={15} aria-hidden /> Invite
          </button>
        }
      />
      <div className="flex max-w-[1240px] flex-col gap-10 p-6 max-md:p-4">
        {sent && (
          <Banner tone="success" onDismiss={() => setSent(null)}>
            <strong>
              Invite sent to {sent.name} ({sent.email}).
            </strong>{" "}
            They’ll show as Invited until they accept. The invite link lasts 7 days.
          </Banner>
        )}

        <section>
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">Engineers by project</h2>
          <div role="tablist" aria-label="Projects" className="mt-4 flex flex-wrap gap-2.5">
            {projects.map((p) => {
              const on = p.id === project.id;
              const full = p.members.length >= SEATS;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setSelected(p.id)}
                  className={`flex items-center gap-4 rounded-[12px] px-4 py-2.5 text-left transition-colors ${on ? "bg-white ring-2 ring-navy" : "bg-mist/70 ring-1 ring-edge hover:bg-mist"}`}
                >
                  <span>
                    <span className="block text-[14.5px] font-semibold">{p.name}</span>
                    <span className="block text-[12.5px] text-fg-muted">{p.number ?? "No project number"}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[12.5px] font-semibold tabular-nums ${full ? "bg-[#FDF3E1] text-medium-fg" : "bg-met-bg text-teal-dark"}`}>
                    {p.members.length} / {SEATS}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={`mt-4 px-6 py-5 max-md:px-4 ${surface}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[16px] font-semibold">
                {project.name} · {project.members.length} of {SEATS} seats used
              </h3>
              <span className="text-[13.5px] text-fg-muted">{free === 1 ? "1 seat free" : `${free} seats free`}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-navy/[0.08]" aria-hidden>
              <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${(project.members.length / SEATS) * 100}%` }} />
            </div>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {onProject.map((m) => (
                <li key={m.id} className="flex flex-col rounded-[12px] px-4 py-4 ring-1 ring-edge">
                  <Avatar person={m} size={40} />
                  <p className="mt-3 truncate text-[14.5px] font-semibold">{m.name}</p>
                  <p className="text-[13px] text-fg-muted">
                    {m.role === "admin" ? "Admin" : "Engineer"}
                    {m.state === "invited" && " · Invited"}
                    {m.state === "expired" && " · Invite expired"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRemoving({ member: m, project })}
                    className="mt-4 self-start text-[13.5px] font-medium underline underline-offset-4 hover:no-underline"
                  >
                    Remove from project
                  </button>
                </li>
              ))}
              {Array.from({ length: free }, (_, i) => (
                <li key={`empty-${i}`} className="rounded-[12px] border-[1.5px] border-dashed border-navy/20 bg-mist/40 px-4 py-4">
                  <p className="text-[14px] font-semibold">Empty seat</p>
                  <label className="mt-1 block text-[13px] text-fg-muted">
                    Add an engineer
                    <select
                      value=""
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        const m = byId.get(id);
                        if (m) void run(() => api(`/projects/${project.id}/members`, { method: "POST", json: { userId: id } }), `${m.name} added to ${project.name}`);
                      }}
                      className="mt-2 h-10 w-full rounded-[9px] bg-white px-2.5 text-[14px] text-navy ring-1 ring-edge outline-none focus:ring-2 focus:ring-teal"
                    >
                      <option value="">Choose a member…</option>
                      {candidates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                          {m.state !== "active" ? " (invited)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
            </ul>
            {project.former.length > 0 && (
              <p className="mt-4 text-[13px] text-fg-muted">
                Former members of {project.name}: {project.former.map((id) => byId.get(id)?.name).filter(Boolean).join(", ") || "people who have left"}. Their names stay on the reviews they did.
              </p>
            )}
          </div>
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">
              All members <span className="ml-1.5 text-[13.5px] font-normal text-fg-muted">{members?.length === 1 ? "1 person" : `${members?.length ?? 0} people`}</span>
            </h2>
            <SearchField value={q} onChange={setQ} placeholder="Search by name, email or project" />
          </div>
          <div className={`mt-4 overflow-hidden ${surface}`}>
            <div className="hidden grid-cols-[2fr_1fr_2fr_auto] gap-4 bg-mist/60 px-6 py-3 text-[13px] font-medium text-fg-muted md:grid">
              <span>Name</span>
              <span>Role</span>
              <span>Projects</span>
              <span className="w-[170px]" />
            </div>
            <ul className="divide-y divide-hairline">
              {shown.map((m) => (
                <li key={m.id} className="grid items-center gap-x-4 gap-y-2 px-6 py-3.5 max-md:px-4 md:grid-cols-[2fr_1fr_2fr_auto]">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar person={m} size={36} />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-medium">
                        {m.name}
                        {m.id === me.id && <span className="ml-1.5 font-normal text-fg-subtle">(you)</span>}
                      </p>
                      <p className="truncate text-[13px] text-fg-muted">{m.email}</p>
                    </div>
                  </div>
                  <div className="text-[14px]">
                    {m.id === me.id ? (
                      m.role === "admin" ? "Admin" : "Engineer"
                    ) : (
                      <select
                        aria-label={`Role for ${m.name}`}
                        value={m.role}
                        onChange={(e) => void run(() => api(`/members/${m.id}`, { method: "PATCH", json: { role: e.target.value } }), `${m.name} is now ${e.target.value === "admin" ? "an admin" : "an engineer"}`)}
                        className="-ml-1 h-8 rounded-[7px] bg-transparent px-1 text-[14px] outline-none hover:bg-mist focus:ring-2 focus:ring-teal"
                      >
                        <option value="engineer">Engineer</option>
                        <option value="admin">Admin</option>
                      </select>
                    )}
                    {m.state !== "active" && (
                      <p className={`text-[12.5px] ${m.state === "expired" ? "text-high-fg" : "text-fg-muted"}`}>
                        {m.state === "expired" ? "Invite expired" : `Invited ${formatDate(m.invitedAt)}`}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {m.projects.length > 0 ? (
                      m.projects.map((id) => (
                        <span key={id} className="rounded-[6px] bg-navy/[0.06] px-2 py-0.5 text-[12.5px] font-medium">
                          {projectName(id)}
                        </span>
                      ))
                    ) : (
                      <span className="text-[13.5px] text-fg-muted">Not on a project</span>
                    )}
                  </div>
                  <div className="flex gap-1.5 md:w-[170px] md:justify-end">
                    {m.state !== "active" && (
                      <>
                        <button type="button" onClick={() => void run(() => api(`/members/${m.id}/resend`, { method: "POST" }), `Invite sent again to ${m.name}`)} className={appButton("outline", "h-8 px-3")}>
                          Resend
                        </button>
                        <button type="button" onClick={() => setCancelling(m)} className={appButton("ghost", "h-8 px-3")}>
                          Cancel invite
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {members && shown.length === 0 && <li className="px-6 py-8 text-center text-[14px] text-fg-muted">Nobody matches “{q.trim()}”.</li>}
            </ul>
          </div>
        </section>
      </div>

      {inviting && (
        <InviteDrawer
          onClose={() => setInviting(false)}
          onSent={async (m) => {
            setInviting(false);
            setSent(m);
            await changed();
          }}
        />
      )}

      {removing && (
        <Dialog
          title={`Remove ${removing.member.name} from ${removing.project.name}?`}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <button type="button" onClick={() => setRemoving(null)} className={appButton("ghost", "h-9 px-3.5")}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const { member, project: p } = removing;
                  setRemoving(null);
                  void run(() => api(`/projects/${p.id}/members/${member.id}`, { method: "DELETE" }), `${member.name} removed from ${p.name}`);
                }}
                className={appButton("primary", "h-9 px-3.5")}
              >
                Remove
              </button>
            </>
          }
        >
          <p>Their seat is freed and their name stays on every review they did, including archived reports.</p>
        </Dialog>
      )}

      {cancelling && (
        <Dialog
          title={`Cancel ${cancelling.name}’s invite?`}
          onClose={() => setCancelling(null)}
          actions={
            <>
              <button type="button" onClick={() => setCancelling(null)} className={appButton("ghost", "h-9 px-3.5")}>
                Keep it
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = cancelling;
                  setCancelling(null);
                  if (sent?.id === m.id) setSent(null);
                  void run(() => api(`/members/${m.id}/invite`, { method: "DELETE" }), `${m.name}’s invite cancelled`);
                }}
                className={appButton("primary", "h-9 px-3.5")}
              >
                Cancel invite
              </button>
            </>
          }
        >
          <p>The link in their email stops working and their project seats are freed. You can invite them again later.</p>
        </Dialog>
      )}
    </>
  );
}

/** Invite people (mockup 15). Send invite stays off until there's a name and a valid email address. */
function InviteDrawer({ onClose, onSent }: { onClose: () => void; onSent: (m: Member) => void }) {
  const { projects } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"engineer" | "admin">("engineer");
  const [picked, setPicked] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim().length > 0 && EMAIL.test(email.trim());

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const { member } = await api<{ member: Member }>("/members/invite", {
        method: "POST",
        json: { name: name.trim(), email: email.trim(), role, projectIds: picked, message: message.trim() },
      });
      onSent(member);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The invite couldn’t be sent. Try again.");
      setBusy(false);
    }
  }

  const field =
    "mt-2 h-11 w-full rounded-[10px] bg-white px-3.5 text-[14.5px] shadow-[0_1px_2px_rgba(14,42,71,.05)] ring-1 ring-edge outline-none placeholder:text-fg-subtle hover:ring-navy/25 focus:ring-2 focus:ring-teal";

  return (
    <Drawer
      title="Invite people"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={appButton("ghost", "h-10 px-4")}>
            Cancel
          </button>
          <button type="button" onClick={send} disabled={!ready || busy} className={appButton("primary", "h-10 px-4")}>
            Send invite
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <label className="block">
          <span className="text-[14px] font-medium">Full name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" className={field} />
        </label>
        <label className="block">
          <span className="text-[14px] font-medium">Email address</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="off" className={field} />
        </label>

        <fieldset>
          <legend className="text-[14px] font-medium">Role</legend>
          <div className="mt-2 flex flex-col gap-2.5">
            {(
              [
                ["engineer", "Engineer", "Reviews documents on the projects they’re added to"],
                ["admin", "Admin", "Also manages members, standard licences and project settings"],
              ] as const
            ).map(([value, label, hint]) => (
              <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-[12px] px-4 py-3 ${role === value ? "ring-2 ring-navy" : "ring-1 ring-edge hover:ring-navy/25"}`}>
                <input type="radio" name="role" checked={role === value} onChange={() => setRole(value)} className="mt-1 size-4 accent-navy" />
                <span>
                  <span className="block text-[14.5px] font-semibold">{label}</span>
                  <span className="block text-[13px] text-fg-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-[14px] font-medium">
            Projects <span className="font-normal text-fg-muted">(optional)</span>
          </legend>
          <p className="mt-0.5 text-[13px] text-fg-muted">They take one seat on every project you add them to. You can change this later.</p>
          <div className="mt-2.5 flex flex-col gap-2.5">
            {projects.map((p) => {
              const on = picked.includes(p.id);
              const full = p.members.length >= SEATS;
              return (
                <label
                  key={p.id}
                  className={`flex items-center gap-3 rounded-[12px] px-4 py-3 ${full ? "cursor-not-allowed bg-mist/60 text-fg-subtle ring-1 ring-edge" : on ? "cursor-pointer bg-teal-tint/50 ring-2 ring-teal" : "cursor-pointer ring-1 ring-edge hover:ring-navy/25"}`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={full}
                    onChange={() => setPicked((x) => (on ? x.filter((i) => i !== p.id) : [...x, p.id]))}
                    className="size-4 accent-navy"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold">{p.name}</span>
                    <span className="block text-[13px] text-fg-muted">{p.number ?? "No project number"}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${full ? "bg-[#FDF3E1] text-medium-fg" : "bg-met-bg text-teal-dark"}`}>
                    {full ? `Full · ${SEATS} of ${SEATS}` : `${p.members.length} of ${SEATS} seats used`}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="text-[14px] font-medium">
            Message <span className="font-normal text-fg-muted">(optional)</span>
          </span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Added to the invite email"
            className="mt-2 w-full rounded-[10px] bg-white px-3.5 py-2.5 text-[14.5px] ring-1 ring-edge outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-teal"
          />
        </label>

        {error && (
          <p role="alert" className="text-[13.5px] font-medium text-high-fg">
            {error}
          </p>
        )}
      </div>
    </Drawer>
  );
}

