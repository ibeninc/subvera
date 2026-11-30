"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { CircleAlert, Download, FileSpreadsheet, LoaderCircle, TriangleAlert, Upload, X } from "lucide-react";
import { useApp } from "@/components/app/AppContext";
import { Dialog, EmptyState } from "@/components/app/kit";
import { Section } from "@/components/app/form";
import { Card, PageHeader, StatusPill, appButton, shortDate } from "@/components/app/ui";
import { ApiError, api, download } from "@/lib/api";
import type { TaggingOverview, TaggingRelease } from "@/lib/data";

/*
 * Super admin page for the tagging every organisation's reviews use. The metadata workbooks are the
 * source of truth: upload one or more, read what would change, then publish. Earlier releases stay
 * available to roll back to.
 */

type Confirm = { kind: "publish" | "rollback" | "discard"; release: TaggingRelease } | null;

export function TaggingAdmin() {
  const { me } = useApp();
  if (!me.superadmin) {
    return (
      <>
        <PageHeader crumb="Subvera admin" title="Tagging" />
        <EmptyState title="Only Subvera super admins can manage tagging.">
          Tagging is shared by every organisation. Ask Subvera if a workbook needs updating.
        </EmptyState>
      </>
    );
  }
  return <TaggingReleases />;
}

function TaggingReleases() {
  const { toast } = useApp();
  const [overview, setOverview] = useState<TaggingOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setOverview(await api<TaggingOverview>("/admin/tagging"));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Tagging could not be loaded. Try again.");
    }
  }, []);

  useEffect(() => {
    // Fetch once on arrival; setState happens after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function act() {
    if (!confirm) return;
    const { kind, release } = confirm;
    setWorking(true);
    try {
      if (kind === "discard") await api(`/admin/tagging/releases/${release.id}`, { method: "DELETE" });
      else await api(`/admin/tagging/releases/${release.id}/publish`, { method: "POST" });
      // Refresh first, so the page already shows the change when the confirmation appears.
      await load();
      setConfirm(null);
      toast(kind === "discard" ? "Draft discarded" : kind === "rollback" ? `Rolled back to release ${release.id}` : `Release ${release.id} is live`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Something went wrong. Try again.", "error");
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      <PageHeader
        crumb="Subvera admin"
        title="Tagging"
        meta="The metadata workbooks are the source of truth. Upload one workbook or several, check what would change, then publish. Changes apply to every organisation’s new reviews; reviews already started keep the tagging they used."
      />
      <div className="mx-auto flex max-w-[880px] flex-col gap-4 p-6 max-md:p-4">
        {loadError && <ErrorBox title={loadError} />}
        {!overview && !loadError && (
          <p className="flex items-center gap-2 text-[14px] text-fg-muted">
            <LoaderCircle size={16} className="animate-spin" aria-hidden /> Loading tagging
          </p>
        )}
        {overview && (
          <>
            <LiveRelease release={overview.active} />
            <UploadForm onUploaded={load} />
            {overview.drafts.map((d) => (
              <DraftRelease
                key={d.id}
                release={d}
                stale={d.baseReleaseId !== (overview.active?.id ?? null)}
                onPublish={() => setConfirm({ kind: "publish", release: d })}
                onDiscard={() => setConfirm({ kind: "discard", release: d })}
              />
            ))}
            <History releases={overview.history} onRollback={(r) => setConfirm({ kind: "rollback", release: r })} />
          </>
        )}
      </div>

      {confirm && (
        <Dialog
          title={
            confirm.kind === "publish"
              ? `Publish release ${confirm.release.id}?`
              : confirm.kind === "rollback"
                ? `Roll back to release ${confirm.release.id}?`
                : `Discard draft ${confirm.release.id}?`
          }
          onClose={() => !working && setConfirm(null)}
          actions={
            <>
              <button type="button" onClick={() => setConfirm(null)} disabled={working} className={appButton("outline")}>
                Cancel
              </button>
              <button type="button" onClick={act} disabled={working} aria-busy={working} className={appButton("primary")}>
                {working && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
                {confirm.kind === "publish" ? "Publish" : confirm.kind === "rollback" ? "Roll back" : "Discard"}
              </button>
            </>
          }
        >
          {confirm.kind === "discard"
            ? "The uploaded workbooks and their preview are removed. The live tagging doesn’t change."
            : `Every organisation’s new reviews will use this tagging (${confirm.release.counts.documentTypes} document types). The current release is kept, so you can roll back.`}
        </Dialog>
      )}
    </>
  );
}

function LiveRelease({ release }: { release: TaggingRelease | null }) {
  if (!release) {
    return (
      <Section title="Live tagging">
        <p className="text-[14px] text-fg-muted">No tagging is published yet. Upload the workbooks below to create the first release.</p>
      </Section>
    );
  }
  const warnings = release.summary.warnings ?? [];
  return (
    <Section
      title={`Live tagging: release ${release.id}`}
      subtitle={
        release.publishedAt
          ? `Published ${shortDate(release.publishedAt)}${release.publishedBy ? ` by ${release.publishedBy.name}` : ""}`
          : undefined
      }
    >
      <div className="flex flex-wrap gap-x-8 gap-y-2 text-[14px]">
        <Stat label="Document types" value={release.counts.documentTypes} />
        <Stat label="Values" value={release.counts.values} />
        <div>
          <p className="text-[12.5px] text-fg-subtle">Master workbook</p>
          <p className="mt-0.5">
            {release.hasMaster ? <StatusPill tone="teal">Loaded</StatusPill> : <StatusPill tone="red">Not loaded</StatusPill>}
          </p>
        </div>
      </div>
      {(release.summary.note || release.files.length > 0 || warnings.length > 0) && (
        <div className="mt-5 flex flex-col gap-5">
          {release.summary.note && <p className="text-[13.5px] text-fg-muted">{release.summary.note}</p>}
          <Files release={release} />
          <Warnings warnings={warnings} />
        </div>
      )}
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-[12.5px] text-fg-subtle">{label}</p>
      <p className="mt-0.5 text-[20px] leading-tight font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Files({ release }: { release: TaggingRelease }) {
  if (!release.files.length) return null;
  return (
    <div>
      <p className="text-[13px] font-medium">Workbooks in this upload</p>
      <ul className="mt-2 flex flex-col divide-y divide-hairline rounded-[10px] ring-1 ring-hairline">
        {release.files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 px-3 py-2 text-[13.5px]">
            <FileSpreadsheet size={16} className="shrink-0 text-fg-subtle" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{f.name}</span>
              <span className="block truncate text-[12px] text-fg-subtle">
                {f.kind === "master" ? "Master lists" : `${f.sheets.length} sheet${f.sheets.length === 1 ? "" : "s"}`}: {f.sheets.join(", ")}
              </span>
            </span>
            <button
              type="button"
              onClick={() => download(`/admin/tagging/releases/${release.id}/files/${f.id}`, f.name)}
              className={appButton("ghost", "shrink-0")}
              aria-label={`Download ${f.name}`}
            >
              <Download size={14} aria-hidden /> Download
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <details className="rounded-[10px] bg-[#FFF8EB] px-3.5 py-2.5 text-[13.5px] ring-1 ring-[#F5D9A8]">
      <summary className="flex cursor-pointer items-center gap-2 font-medium text-[#8A5A00]">
        <TriangleAlert size={15} aria-hidden />
        {warnings.length} thing{warnings.length === 1 ? "" : "s"} to check
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[#6B4A0B]">
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </details>
  );
}

function ErrorBox({ title, details = [] }: { title: string; details?: string[] }) {
  return (
    <div role="alert" className="rounded-[10px] bg-high-fg/[0.07] px-3.5 py-3 text-[13.5px] text-high-fg">
      <p className="flex items-center gap-2 font-medium">
        <CircleAlert size={15} aria-hidden /> {title}
      </p>
      {details.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UploadForm({ onUploaded }: { onUploaded: () => Promise<void> }) {
  const { toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<{ title: string; details: string[] } | null>(null);

  function add(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list);
    setFiles((current) => [...current.filter((f) => !picked.some((p) => p.name === f.name)), ...picked]);
    setError(null);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    add(e.dataTransfer.files);
  }

  async function submit() {
    if (!files.length || busy) return;
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    setBusy(true);
    setError(null);
    try {
      const { release } = await api<{ release: TaggingRelease }>("/admin/tagging/releases", { method: "POST", form });
      await onUploaded();
      setFiles([]);
      if (input.current) input.current.value = "";
      toast(`Draft ${release.id} ready to check`);
    } catch (err) {
      setError(
        err instanceof ApiError ? { title: err.message, details: err.details } : { title: "Something went wrong. Try again.", details: [] },
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Upload workbooks"
      subtitle="Any number of .xlsx workbooks: one workflow workbook, several, or the full set with the master workbook. Each sheet replaces the document type it defines; a sheet removed from a workbook removes that document type."
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-2 rounded-[12px] border border-dashed px-4 py-7 text-center transition-colors ${
          dragging ? "border-teal bg-met-bg" : "border-navy/20 bg-mist/40"
        }`}
      >
        <Upload size={20} className="text-fg-subtle" aria-hidden />
        <p className="text-[14px]">Drop workbooks here, or</p>
        <label className={appButton("outline", "cursor-pointer")}>
          Choose files
          <input
            ref={input}
            type="file"
            multiple
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => add(e.target.files)}
            className="sr-only"
          />
        </label>
      </div>

      {files.length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-hairline rounded-[10px] ring-1 ring-hairline">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-3 px-3 py-2 text-[13.5px]">
              <FileSpreadsheet size={16} className="shrink-0 text-fg-subtle" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <button
                type="button"
                onClick={() => setFiles((current) => current.filter((x) => x !== f))}
                aria-label={`Remove ${f.name}`}
                className={appButton("ghost", "px-1.5")}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <div className="mt-4">
          <ErrorBox title={error.title} details={error.details} />
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button type="button" onClick={submit} disabled={!files.length || busy} aria-busy={busy} className={appButton("primary")}>
          {busy && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
          {busy ? "Checking" : "Check upload"}
        </button>
      </div>
    </Section>
  );
}

function DraftRelease({
  release,
  stale,
  onPublish,
  onDiscard,
}: {
  release: TaggingRelease;
  stale: boolean;
  onPublish: () => void;
  onDiscard: () => void;
}) {
  const { added = [], removed = [], changed = [], master, warnings = [] } = release.summary;
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-6 py-4 max-md:px-4">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold">
            Draft release {release.id} <StatusPill tone="blue">Not published</StatusPill>
          </h3>
          <p className="mt-0.5 text-[13px] text-fg-subtle">
            Uploaded {shortDate(release.createdAt)}
            {release.createdBy ? ` by ${release.createdBy.name}` : ""}. {release.counts.documentTypes} document types after publishing.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onDiscard} className={appButton("outline")}>
            Discard
          </button>
          <button type="button" onClick={onPublish} disabled={stale} className={appButton("primary")}>
            Publish
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-5 px-6 py-5 max-md:px-4">
        {stale && (
          <ErrorBox title="The live tagging changed after this draft was uploaded. Discard it and upload the workbooks again." />
        )}
        {master && (
          <p className="text-[14px]">
            Master workbook <strong className="font-medium">{master === "added" ? "added" : "updated"}</strong>.
          </p>
        )}
        <ChangeList title="Added" tone="teal" items={added.map((a) => ({ key: a.tag, title: `${a.label} (${a.tag})` }))} />
        <ChangeList
          title="Removed"
          tone="red"
          items={removed.map((r) => ({ key: r.tag, title: `${r.label} (${r.tag})`, lines: r.reason ? [r.reason] : [] }))}
        />
        <ChangeList title="Changed" tone="blue" items={changed.map((c) => ({ key: c.tag, title: `${c.label} (${c.tag})`, lines: c.changes }))} />
        <Files release={release} />
        <Warnings warnings={warnings} />
      </div>
    </Card>
  );
}

function ChangeList({
  title,
  tone,
  items,
}: {
  title: string;
  tone: "teal" | "red" | "blue";
  items: { key: string; title: string; lines?: string[] }[];
}) {
  if (!items.length) return null;
  return (
    <div>
      <p className="flex items-center gap-2 text-[13px] font-medium">
        <StatusPill tone={tone}>{title}</StatusPill>
        {items.length} document type{items.length === 1 ? "" : "s"}
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.key} className="text-[13.5px]">
            <p className="font-medium">{item.title}</p>
            {item.lines && item.lines.length > 0 && (
              <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-fg-muted">
                {item.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function History({ releases, onRollback }: { releases: TaggingRelease[]; onRollback: (r: TaggingRelease) => void }) {
  if (!releases.length) return null;
  return (
    <Section title="Earlier releases" subtitle="Roll back to make an earlier release live again. The current one is kept.">
      <ul className="flex flex-col divide-y divide-hairline">
        {releases.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13.5px] first:pt-0 last:pb-0">
            <span>
              <span className="font-medium">Release {r.id}</span>
              <span className="text-fg-muted">
                {" "}
                · published {shortDate(r.publishedAt)}
                {r.publishedBy ? ` by ${r.publishedBy.name}` : ""} · {r.counts.documentTypes} document types
              </span>
            </span>
            <button type="button" onClick={() => onRollback(r)} className={appButton("outline")}>
              Roll back
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
