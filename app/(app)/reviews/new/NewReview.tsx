"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CloudUpload, LoaderCircle, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { toggle, useApp } from "@/components/app/AppContext";
import { Group, OptionTile, Section, Select, WizardStepper } from "@/components/app/form";
import { FileTile, PageIntro, SearchField, gutter } from "@/components/app/kit";
import { appButton, shortDate, surface } from "@/components/app/ui";
import { ApiError, api } from "@/lib/api";
import {
  scopeStepsFor,
  standardsCount,
  standardsFor,
  wizardSteps,
  type DocumentCategory,
  type DocumentTypeInfo,
  type MetadataGroup,
  type Standard,
} from "@/lib/data";

/** The spec's upload limit. The server checks it too, along with the 100-page limit. */
const MAX_BYTES = 100 * 1024 * 1024;

/** The question each screen asks, by step title. */
const headings: Record<string, { title: string; sub: string }> = {
  Document: { title: "What kind of document is it?", sub: "This decides which requirements apply, so the review only checks what’s relevant." },
  "Umbilical scope": { title: "Which umbilical does it cover?", sub: "Pick everything the document describes. You can choose more than one in each group." },
  "Project phase": { title: "Which project phases does it cover?", sub: "Pick the phases the document deals with." },
  "Analysis scope": { title: "Which analyses does it cover?", sub: "Pick each analysis the document reports on." },
  "Termination and ancillary scope": { title: "Which terminations and ancillaries does it cover?", sub: "Pick each item the document describes." },
  "Installation scope": { title: "Which installation activities does it cover?", sub: "Pick each activity the document describes." },
  "Standards and upload": { title: "Pick the standards and add the file", sub: "Choose what to check against, then upload the PDF." },
};

/*
 * The document types and their options come from the controlled metadata on the server
 * (GET /api/metadata/...). They're read-only reference data, so the wizard fetches them itself.
 */
function useMetadata(docType: string) {
  const { toast } = useApp();
  const [categories, setCategories] = useState<DocumentCategory[] | null>(null);
  const [info, setInfo] = useState<DocumentTypeInfo | null>(null);

  useEffect(() => {
    // Nothing is pre-picked (GSC Rev02): the engineer chooses the category, then the type.
    api<{ categories: DocumentCategory[] }>("/metadata/document-types")
      .then(({ categories }) => setCategories(categories))
      .catch((e) => toast(e instanceof ApiError ? e.message : "The document types couldn’t be loaded.", "error"));
  }, [toast]);

  useEffect(() => {
    if (!docType) return;
    api<DocumentTypeInfo>(`/metadata/document-types/${docType}`)
      .then(setInfo)
      .catch((e) => toast(e instanceof ApiError ? e.message : "The options for this document type couldn’t be loaded.", "error"));
  }, [docType, toast]);

  // Only the info for the type that's selected now; a stale one would show the wrong options.
  return { categories, info: info?.tag === docType ? info : null };
}

/** A step's required groups all have a selection. */
function stepComplete(groups: MetadataGroup[], selections: Record<string, string[]>) {
  return groups.filter((g) => g.required).every((g) => (selections[g.key] ?? []).length > 0);
}

export function NewReview() {
  const { draftVersion } = useApp();
  // A fresh wizard (step one, default document type) each time the draft is reset.
  return <Wizard key={draftVersion} />;
}

function Wizard() {
  const router = useRouter();
  const { draft, startReview, resetDraft, findReviewOf, standards, project } = useApp();
  // Only ticks the person can use count; the server checks again when the review is created.
  const ticked = standardsFor(standards, project.operator).filter((s) => draft.standards.includes(s.standard) && !s.lockedReason).length;
  const { categories, info } = useMetadata(draft.docType);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const top = useRef<HTMLDivElement>(null);
  // Clear the draft only once the wizard has gone, so it doesn't flash empty while navigating away.
  const started = useRef(false);
  const reset = useRef(resetDraft);
  useEffect(() => {
    reset.current = resetDraft;
  }, [resetDraft]);
  useEffect(
    () => () => {
      if (started.current) reset.current();
    },
    [],
  );
  // One review per revision: the findings would be the same, so a second one adds nothing.
  const existing = draft.file ? findReviewOf(draft.file.name) : undefined;

  /*
   * Screens: Document, then a scope step for each part of the scope the user has to pick (none for some
   * document types), then Standards and upload. The last stepper item, Review, is the running review itself.
   */
  const scopeSteps = scopeStepsFor(info);
  const steps = wizardSteps(info);
  const uploadStep = scopeSteps.length + 1;
  const scope = step > 0 && step < uploadStep ? scopeSteps[step - 1] : null;

  const canContinue =
    Boolean(info) &&
    (step === 0
      ? Boolean(info?.canStart)
      : scope
        ? stepComplete(scope.groups, draft.selections)
        : ticked > 0 && Boolean(draft.file) && !existing && !busy);

  const missing = !draft.docType
    ? draft.category
      ? "Pick a document type to continue."
      : "Pick a category and a type to continue."
    : !info
      ? "Loading the options for this document type."
      : step === 0
      ? info.canStart
        ? "Pick a category and a type to continue."
        : "This document type can’t be reviewed yet."
      : scope
        ? "Pick at least one option in each required group."
        : !draft.file
          ? "Add the PDF to continue."
          : existing
            ? "This revision has already been reviewed."
            : "Pick at least one standard.";

  function go(to: number) {
    setStep(to);
    setProblems([]);
    top.current?.scrollIntoView({ block: "start" });
  }

  async function next() {
    if (step < uploadStep) return go(step + 1);
    setBusy(true);
    setProblems([]);
    try {
      const id = await startReview();
      started.current = true;
      router.push(`/reviews/${id}`);
    } catch (e) {
      setBusy(false);
      setProblems(e instanceof ApiError ? [e.message, ...e.details] : ["The review couldn’t be started. Try again."]);
    }
  }

  const h = headings[steps[step]];
  const nextLabel = step < uploadStep ? `Next: ${steps[step + 1].toLowerCase()}` : "Start review";

  return (
    <div ref={top}>
      <PageIntro
        eyebrow={
          <>
            <Link href="/reviews" className="underline-offset-4 hover:text-navy hover:underline">
              Reviews
            </Link>
            <span aria-hidden> / </span>New review
          </>
        }
        title="Start a new review"
        summary="Tell us about the document so Subvera only checks the requirements that apply."
      />

      <div className={`max-w-[920px] pt-9 max-md:pt-7 ${gutter}`}>
        <WizardStepper steps={steps} current={step} />

        <h2 className="mt-9 text-[20px] font-semibold tracking-[-0.015em]">{h.title}</h2>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-fg-muted">{h.sub}</p>

        <div className="mt-6 flex flex-col gap-5">
          {!categories || (step > 0 && !info) ? (
            <p className={`flex items-center gap-2 px-6 py-5 text-[14px] text-fg-muted ${surface}`}>
              <LoaderCircle size={16} className="animate-spin text-teal-dark motion-reduce:animate-none" aria-hidden /> Loading options
            </p>
          ) : (
            <>
              {step === 0 && <DocumentStep categories={categories} info={info} />}
              {scope && <GroupsStep title={scope.title} groups={scope.groups} />}
              {step === uploadStep && <UploadStep />}
            </>
          )}
        </div>

        {problems.length > 0 && (
          <div role="alert" className="mt-5 rounded-[10px] border-l-2 border-high-fg bg-high-fg/[0.06] px-4 py-3 text-[13.5px] leading-relaxed">
            <p className="font-medium text-high-fg">{problems[0]}</p>
            {problems.length > 1 && (
              <ul className="mt-1.5 list-disc pl-5 text-fg-muted">
                {problems.slice(1).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {step === uploadStep && (
          <p className="mt-5 rounded-[10px] border-l-2 border-teal bg-teal-tint/40 px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
            Subvera helps you catch missed non-compliances and missing information. It doesn&rsquo;t confirm compliance. Your engineers review every
            finding and keep final approval.
          </p>
        )}
      </div>

      {/* Action bar stays in reach at the bottom of the screen while you work through a long step */}
      <div className="sticky bottom-0 z-20 mt-10 border-t border-hairline bg-white/90 backdrop-blur-md">
        <div className={`flex max-w-[920px] items-center justify-between gap-4 py-3.5 ${gutter}`}>
          {step === 0 ? (
            <Link href="/reviews" className={appButton("ghost", "h-9 px-3.5")}>
              Cancel
            </Link>
          ) : (
            <button type="button" onClick={() => go(step - 1)} disabled={busy} className={appButton("outline", "h-9 px-3.5")}>
              <ArrowLeft size={15} /> Back
            </button>
          )}
          <div className="flex min-w-0 items-center gap-4">
            {!canContinue && !busy && <span className="truncate text-[13px] text-fg-subtle max-sm:hidden">{missing}</span>}
            <button type="button" onClick={next} disabled={!canContinue} aria-busy={busy} className={appButton("primary", "h-9 px-3.5")}>
              {step === uploadStep && (busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Play size={14} />)}
              {busy ? "Uploading" : nextLabel}
              {step < uploadStep && <ArrowRight size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentStep({ categories, info }: { categories: DocumentCategory[]; info: DocumentTypeInfo | null }) {
  const { draft, updateDraft } = useApp();
  const category = categories.find((c) => c.tag === draft.category);
  const type = category?.types.find((t) => t.tag === draft.docType);

  if (categories.length === 0) {
    return (
      <Section title="Document">
        <p className="text-[14px] text-fg-muted">No document types are loaded yet. Ask your administrator to upload the metadata workbooks.</p>
      </Section>
    );
  }

  return (
    <Section title="Document" subtitle="How would you classify it?">
      <div className="grid gap-4 md:grid-cols-2">
        <Select
          label="Document category"
          hint="The broad area the document belongs to"
          value={category?.label ?? ""}
          placeholder="Choose a category"
          options={categories.map((c) => c.label)}
          onChange={(label) => {
            const next = categories.find((c) => c.label === label)!;
            if (next.tag !== draft.category) updateDraft({ category: next.tag, docType: "", selections: {} });
          }}
        />
        <Select
          label="Document type"
          hint={category ? `The specific type of ${category.label.toLowerCase()}` : "Choose a category first"}
          value={type?.label ?? ""}
          placeholder={category ? "Choose a type" : "Choose a category first"}
          disabled={!category}
          options={category?.types.map((t) => t.label) ?? []}
          onChange={(label) => updateDraft({ docType: category!.types.find((t) => t.label === label)!.tag, selections: {} })}
        />
      </div>
      {info && !info.canStart && (
        <p role="status" className="mt-5 rounded-[10px] border-l-2 border-missing bg-missing-bg px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
          <span className="font-medium text-navy">This document type can&rsquo;t be reviewed yet.</span> {info.blockedReason}
        </p>
      )}
    </Section>
  );
}

/** One standard or specification: Project default when the admin set it, locked with the reason when it can't be used. */
function StandardTile({ standard: s }: { standard: Standard }) {
  const { draft, updateDraft, project } = useApp();
  const locked = Boolean(s.lockedReason);
  return (
    <OptionTile
      label={s.standard}
      description={s.edition}
      checked={!locked && draft.standards.includes(s.standard)}
      disabled={locked}
      note={s.lockedReason}
      badge={project.standards.includes(s.standard) ? "Project default" : undefined}
      onChange={() => updateDraft({ standards: toggle(draft.standards, s.standard) })}
    />
  );
}

/** The groups for one scope step: only those with options. The rest of the scope is added by the server. */
function GroupsStep({ title, groups }: { title: string; groups: MetadataGroup[] }) {
  return (
    <Section title={title}>
      {groups.map((g) => (
        <MetadataOptions key={g.key} group={g} />
      ))}
    </Section>
  );
}

function MetadataOptions({ group }: { group: MetadataGroup }) {
  const { draft, updateDraft } = useApp();
  const picked = draft.selections[group.key] ?? [];
  // The server adds the tags that aren't options (ALL_* and the fixed ones), so those requirements are always checked.
  const hint = group.required ? "Pick at least one." : "Optional. Pick any that apply.";

  return (
    <Group title={group.label} hint={hint}>
      {group.options.map((o) => (
        <OptionTile
          key={o.tag}
          label={o.label}
          checked={picked.includes(o.tag)}
          onChange={() => updateDraft({ selections: { ...draft.selections, [group.key]: toggle(picked, o.tag) } })}
        />
      ))}
    </Group>
  );
}

function UploadStep() {
  const { draft, updateDraft, project, standards, findPerson, findReviewOf, isAdmin } = useApp();
  const available = standardsFor(standards, project.operator);
  const industry = available.filter((s) => s.owner === "Industry");
  const specs = available.filter((s) => s.owner !== "Industry");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shownSpecs = needle ? specs.filter((s) => `${s.standard} ${s.edition}`.toLowerCase().includes(needle)) : specs;
  const existing = draft.file ? findReviewOf(draft.file.name) : undefined;
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function accept(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("That file isn't a PDF. Save it as a PDF and try again.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("That file is larger than 100 MB. Split it or reduce its size and try again.");
      return;
    }
    setError(null);
    updateDraft({ file });
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    accept(e.dataTransfer.files[0]);
  }

  return (
    <>
      <Section
        title="Standards"
        subtitle={`Subvera checks the document against everything you tick. ${project.name}’s defaults are already ticked.`}
        aside={<span className="shrink-0 rounded-full bg-met-bg px-3 py-1 text-[13px] font-semibold text-teal-dark">{standardsCount(available, draft.standards)}</span>}
      >
        {industry.length === 0 ? (
          <p className="text-[14px] text-fg-muted">No approved check-lists are loaded yet. Ask your administrator to upload one.</p>
        ) : (
          <>
            <Group title="Industry standards" columns={2}>
              {industry.map((s) => (
                <StandardTile key={s.id} standard={s} />
              ))}
            </Group>
            <p className="mt-3 text-[13px] text-fg-subtle">Only standards with a valid licence can be ticked. Licences are managed by your company admin.</p>
          </>
        )}

        {project.operator && (
          <div className="mt-6 border-t border-hairline pt-5">
            <p className="text-[14px] font-medium">
              Project specifications <span className="font-normal text-fg-muted">(optional)</span>
            </p>
            <p className="mt-0.5 text-[13px] text-fg-subtle">{project.operator} specifications that apply to this document.</p>
            {specs.length === 0 ? (
              <p className="mt-3 rounded-[10px] bg-mist/60 px-4 py-3 text-[13.5px] text-fg-muted">
                No {project.operator} specifications are loaded yet. Your company admin can ask Subvera for them in Project settings.
              </p>
            ) : (
              <>
                {specs.length > 4 && (
                  <div className="mt-3">
                    <SearchField value={q} onChange={setQ} placeholder={`Search ${project.operator} specifications`} />
                  </div>
                )}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {shownSpecs.map((s) => (
                    <StandardTile key={s.id} standard={s} />
                  ))}
                </div>
                {shownSpecs.length === 0 && <p className="mt-3 text-[13.5px] text-fg-muted">No {project.operator} specification matches “{q.trim()}”.</p>}
              </>
            )}
          </div>
        )}

        <p className="mt-5 text-[13px] text-fg-subtle">
          Project defaults are set by your company admin in{" "}
          {isAdmin ? (
            <Link href="/settings" className="font-medium text-navy underline underline-offset-4 hover:no-underline">
              Project settings
            </Link>
          ) : (
            "Project settings"
          )}
          .
        </p>
      </Section>

      <Section title="File" subtitle="PDF only, up to 100 MB and 100 pages. Text-based PDFs give the best results.">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center rounded-[12px] border-[1.5px] border-dashed px-6 py-10 text-center transition-colors ${
            dragging ? "border-teal bg-teal-tint/60" : "border-navy/20 bg-mist/50 hover:border-navy/30"
          }`}
        >
          <span className={`flex size-11 items-center justify-center rounded-full bg-white ring-1 ring-edge shadow-[0_1px_2px_rgba(14,42,71,.06)] ${dragging ? "text-teal-dark" : "text-fg-muted"}`}>
            <CloudUpload size={20} strokeWidth={1.75} aria-hidden />
          </span>
          <p className="mt-4 text-[15px] font-medium">Drop the PDF here</p>
          <p className="mt-1 text-[13px] text-fg-subtle">or pick it from your computer</p>
          <button type="button" onClick={() => input.current?.click()} className={appButton("outline", "mt-4 h-9 px-4")}>
            Browse files
          </button>
          <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => accept(e.target.files?.[0])} />
          {error && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-high-fg">
              {error}
            </p>
          )}
        </div>

        {draft.file && (
          <div className={`mt-3 flex items-center gap-3.5 p-3.5 ${surface}`}>
            <FileTile tone="navy" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{draft.file.name}</p>
              <p className="mt-0.5 text-[13px] text-fg-subtle">{existing ? "Already reviewed" : "Ready to review"}</p>
            </div>
            <button
              type="button"
              aria-label="Remove file"
              onClick={() => {
                updateDraft({ file: null });
                if (input.current) input.current.value = "";
              }}
              className="flex size-9 items-center justify-center rounded-[8px] text-fg-subtle transition-colors hover:bg-mist hover:text-navy"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        )}

        {existing && (
          <div role="status" className="mt-3 rounded-[10px] border-l-2 border-missing bg-missing-bg px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
            <p>
              <span className="font-medium text-navy">This revision has already been reviewed</span> by{" "}
              {findPerson(existing.reviewedBy)?.name ?? "a former member"} {shortDate(existing.createdAt) === "Today" ? "today" : `on ${shortDate(existing.createdAt)}`}. The
              requirements are fixed for the document type, so a second review would give the same findings.
            </p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <Link
                href={existing.status === "Archived" ? `/archive/${existing.id}` : `/reviews/${existing.id}`}
                className="font-medium text-navy underline underline-offset-4"
              >
                Open {existing.title}
              </Link>
              <span>Reviewing a newer revision? Upload that file instead.</span>
            </p>
          </div>
        )}
      </Section>
    </>
  );
}
