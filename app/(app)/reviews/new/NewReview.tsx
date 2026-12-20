"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CloudUpload, Info, LoaderCircle, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { toggle, useApp } from "@/components/app/AppContext";
import { Group, OptionTile, Section, Select, WizardStepper } from "@/components/app/form";
import {
  EQUIPMENT_SETS,
  alwaysCheckedLine,
  documentNoun,
  groupHint,
  groupMissing,
  groupTitle,
  sentenceCase,
  stepHeading,
  variantCopy,
} from "./scopeCopy";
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
  type MetadataOption,
  type Standard,
} from "@/lib/data";

/** The spec's upload limit. The server checks it too, along with the 100-page limit. */
const MAX_BYTES = 100 * 1024 * 1024;

/** The first and last screens' headings. The scope steps' come from scopeCopy.stepHeading (GSC Rev03 screens). */
const DOCUMENT_HEADING = { title: "Select the document category and type", sub: "Subvera checks the requirements that apply to this type of document." };
const UPLOAD_HEADING = { title: "Pick the standards and add the file", sub: "Choose what to check against, then upload the PDF." };
/** Hidden groups with this many always-checked values get an info line on the last scope step (Component ITP). */
const HIDDEN_INFO_MIN = 3;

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
  // Next looks inactive until the step is complete, but can still be clicked: a click shows what's missing in red (GSC Rev03).
  const [attempted, setAttempted] = useState(false);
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

  const emptyGroup = scope?.groups.find((g) => g.required && !(draft.selections[g.key] ?? []).length);
  const missing = !draft.docType
    ? draft.category
      ? "Select a document type to continue"
      : "Select a category and a type to continue"
    : !info
      ? "Loading the options for this document type"
      : step === 0
        ? info.canStart
          ? "Select a category and a type to continue"
          : "This document type can’t be reviewed yet"
        : scope
          ? emptyGroup
            ? groupMissing(emptyGroup)
            : ""
          : !draft.file
            ? "Add the PDF to continue"
            : existing
              ? "This revision has already been reviewed"
              : "Tick at least one standard to continue";
  // On the first screen the hint waits for a click, as in the client's mockup; later steps show it straight away.
  const showMissing = !canContinue && !busy && Boolean(missing) && (step > 0 || attempted);

  // Groups with nothing to pick but several values that are always checked are named on the last scope step.
  const hiddenChecked =
    scope && scope === scopeSteps[scopeSteps.length - 1]
      ? (info?.groups ?? []).filter((g) => g.options.length === 0 && g.alwaysChecked.length >= HIDDEN_INFO_MIN)
      : [];

  function go(to: number) {
    setStep(to);
    setProblems([]);
    setAttempted(false);
    top.current?.scrollIntoView({ block: "start" });
  }

  async function next() {
    if (!canContinue) return setAttempted(true);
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

  const h = step === 0 ? DOCUMENT_HEADING : scope && info ? stepHeading(scope, documentNoun(info.tag, info.label)) : UPLOAD_HEADING;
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
        summary="Describe the document, choose the standards and upload it for review."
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
              {scope && <GroupsStep groups={scope.groups} hidden={hiddenChecked} attempted={attempted} />}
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
          <Link href="/reviews" className={appButton("ghost", "h-9 px-3.5")}>
            Cancel
          </Link>
          <div className="flex min-w-0 items-center gap-3">
            {showMissing && (
              <span role="status" className="truncate text-[13px] text-fg-subtle max-sm:hidden">
                {missing}
              </span>
            )}
            {step > 0 && (
              <button type="button" onClick={() => go(step - 1)} disabled={busy} className={appButton("outline", "h-9 px-3.5")}>
                Back
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={busy}
              aria-disabled={!canContinue}
              aria-busy={busy}
              className={canContinue || busy ? appButton("primary", "h-9 px-3.5") : `${appButton("primary", "h-9 px-3.5")} !bg-navy/[0.08] !text-fg-muted !shadow-none`}
            >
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
    <div className={`px-6 py-6 max-md:px-4 ${surface}`}>
      <div className="grid gap-4 md:grid-cols-2">
        <Select
          label="Document category"
          hint="For example, calculation, procedure or design report"
          value={category?.label ?? ""}
          placeholder="Select a category…"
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
    </div>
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

/** The groups for one scope step, on one card: only those with options. The rest of the scope is added by the server. */
function GroupsStep({ groups, hidden, attempted }: { groups: MetadataGroup[]; hidden: MetadataGroup[]; attempted: boolean }) {
  return (
    <div className={`divide-y divide-hairline px-6 max-md:px-4 ${surface}`}>
      {groups.map((g) => (
        <div key={g.key} className="py-6">
          {g.single ? <SingleOptions group={g} attempted={attempted} /> : <MetadataOptions group={g} attempted={attempted} />}
        </div>
      ))}
      {hidden.length > 0 && (
        <div className="flex flex-col gap-2 py-5">
          {hidden.map((g) => (
            <InfoLine key={g.key} labels={g.alwaysChecked} />
          ))}
        </div>
      )}
    </div>
  );
}

/** "Umbilical load-out is always checked, so it is not listed." */
function InfoLine({ labels }: { labels: string[] }) {
  return (
    <p className="flex items-start gap-2 rounded-[10px] bg-mist/70 px-4 py-2.5 text-[13px] leading-relaxed text-fg-muted">
      <Info size={14} className="mt-[3px] shrink-0" aria-hidden />
      {alwaysCheckedLine(labels)}
    </p>
  );
}

/** Title, hint and counter. The hint and counter turn red once Next was clicked with nothing ticked. */
function GroupHeader({ group, count, invalid, aside }: { group: MetadataGroup; count?: number; invalid: boolean; aside?: ReactNode }) {
  const tone = invalid ? "text-high-fg" : "text-fg-subtle";
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <legend className="text-[14px] font-semibold">{groupTitle(group)}</legend>
        <p className={`mt-0.5 text-[13px] ${tone}`}>{groupHint(group)}</p>
      </div>
      {count !== undefined && (
        <div className="flex shrink-0 items-center gap-4 text-[13px]">
          <span className={tone} aria-live="polite">
            {count} of {group.options.length} selected
          </span>
          {aside}
        </div>
      )}
    </div>
  );
}

const tileGrid = "grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3";

function MetadataOptions({ group, attempted }: { group: MetadataGroup; attempted: boolean }) {
  const { draft, updateDraft } = useApp();
  const picked = draft.selections[group.key] ?? [];
  const set = (tags: string[]) => updateDraft({ selections: { ...draft.selections, [group.key]: tags } });
  const all = group.options.map((o) => o.tag);
  const allPicked = all.every((t) => picked.includes(t));
  // Dynamic or static is a real choice, so it has no Select all (GSC Rev03 screens).
  const selectAll =
    group.key !== "umbilical_type" && group.options.length > 1 ? (
      <button type="button" onClick={() => set(allPicked ? [] : all)} className="font-semibold text-navy underline underline-offset-4 hover:no-underline">
        {allPicked ? "Clear all" : "Select all"}
      </button>
    ) : undefined;

  const tile = (o: MetadataOption) => (
    <OptionTile key={o.tag} label={sentenceCase(o.label)} checked={picked.includes(o.tag)} onChange={() => set(toggle(picked, o.tag))} />
  );
  // The 25 pieces of equipment are easier to scan in the screens' five sets.
  const sets =
    group.key === "ancillary_scope"
      ? [
          ...EQUIPMENT_SETS.map((s) => ({ title: s.title, options: s.tags.flatMap((t) => group.options.filter((o) => o.tag === t)) })),
          { title: "Other equipment", options: group.options.filter((o) => !EQUIPMENT_SETS.some((s) => s.tags.includes(o.tag))) },
        ].filter((s) => s.options.length > 0)
      : null;

  return (
    <fieldset>
      <GroupHeader group={group} count={picked.length} invalid={attempted && group.required && picked.length === 0} aside={selectAll} />
      {sets ? (
        sets.map((s) => (
          <div key={s.title} className="mt-4">
            <p className="mb-2.5 text-[13px] font-semibold text-fg-muted">{s.title}</p>
            <div className={tileGrid}>{s.options.map(tile)}</div>
          </div>
        ))
      ) : (
        <div className={`mt-3.5 ${tileGrid}`}>{group.options.map(tile)}</div>
      )}
      {group.alwaysChecked.length > 0 && (
        <div className="mt-4">
          <InfoLine labels={group.alwaysChecked} />
        </div>
      )}
    </fieldset>
  );
}

/**
 * A Component document's one component (radio buttons). Steel tubes then asks uncoated, coated or both: the
 * server sends Steel Tubes (Coated) as a variant of Steel Tubes. One of them always stays ticked.
 */
function SingleOptions({ group, attempted }: { group: MetadataGroup; attempted: boolean }) {
  const { draft, updateDraft } = useApp();
  const picked = draft.selections[group.key] ?? [];
  const set = (tags: string[]) => updateDraft({ selections: { ...draft.selections, [group.key]: tags } });
  const baseOf = (tag: string) => group.options.find((o) => o.tag === tag)?.variantOf ?? tag;
  const chosen = picked.length ? baseOf(picked[0]) : "";
  const bases = group.options.filter((o) => !o.variantOf);
  const variants = group.options.filter((o) => o.variantOf === chosen);
  const base = bases.find((o) => o.tag === chosen);
  const copy = base && variants.length ? variantCopy(base.label, variants.map((v) => v.label)) : null;
  const tickVariant = (tag: string) => {
    const next = toggle(picked, tag);
    if (next.length) set(group.options.map((o) => o.tag).filter((t) => next.includes(t)));
  };

  return (
    <fieldset>
      <GroupHeader group={group} invalid={attempted && picked.length === 0} />
      <div className={`mt-3.5 ${tileGrid}`}>
        {bases.map((o) => (
          <OptionTile key={o.tag} radio={group.key} label={sentenceCase(o.label)} checked={chosen === o.tag} onChange={() => set([o.tag])} />
        ))}
      </div>
      {base && copy && (
        <fieldset className="mt-4 rounded-[12px] bg-mist/70 px-5 py-4">
          <legend className="float-left w-full text-[14px] font-semibold">{copy.title}</legend>
          <p className="clear-both mt-0.5 text-[13px] text-fg-subtle">{copy.hint}</p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            <OptionTile label={copy.plain} checked={picked.includes(base.tag)} onChange={() => tickVariant(base.tag)} />
            {variants.map((v, i) => (
              <OptionTile key={v.tag} label={copy.qualifiers[i]} checked={picked.includes(v.tag)} onChange={() => tickVariant(v.tag)} />
            ))}
          </div>
        </fieldset>
      )}
      {group.alwaysChecked.length > 0 && (
        <div className="mt-4">
          <InfoLine labels={group.alwaysChecked} />
        </div>
      )}
    </fieldset>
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
