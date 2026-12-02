"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Archive, Check, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useApp, useReview } from "@/components/app/AppContext";
import { EmptyState, FilterTabs, PageBody, PageIntro, SearchField, SectionTitle } from "@/components/app/kit";
import { Card, ClauseRef, KindDot, KindText, PageHeader, appButton, kindLabel, surface } from "@/components/app/ui";
import {
  formatDate,
  progressSteps,
  undecided,
  unreadableNote,
  type CommentSheetChoice as CommentSheetChoiceValue,
  type Finding,
  type FindingKind,
  type ReviewDetail,
} from "@/lib/data";
import { Badge } from "@/components/ui/Logo";

export function Findings() {
  const { id } = useParams<{ id: string }>();
  const review = useReview(Number(id));

  if (review === undefined) {
    return (
      <>
        <PageHeader crumb={<Link href="/reviews">Reviews</Link>} title="Findings" />
        <p className="flex items-center gap-2 p-6 text-[13.5px] text-fg-muted">
          <LoaderCircle size={15} className="animate-spin text-teal-dark motion-reduce:animate-none" aria-hidden /> Loading the review
        </p>
      </>
    );
  }

  if (!review) {
    return (
      <>
        <PageHeader crumb={<Link href="/reviews">Reviews</Link>} title="Review not found" />
        <div className="p-6 text-[13.5px] text-navy/60">
          This review doesn&apos;t exist, or it was deleted.{" "}
          <Link href="/reviews" className="font-medium text-navy underline">
            Go to all reviews
          </Link>
          .
        </div>
      </>
    );
  }

  if (review.status === "Running") return <Progress review={review} />;
  if (review.status === "Failed") return <FailedReview review={review} />;
  return <Results review={review} />;
}

/* ------------------------------------------------------------ progress */

/*
 * The review runs on the server; useReview polls it every few seconds. The AI check is one long
 * step, so the bar shows activity rather than a percentage, and the list shows which stage it's at.
 */
function Progress({ review }: { review: ReviewDetail }) {
  const router = useRouter();
  const { cancelReview, toast } = useApp();
  const steps = progressSteps(review.standards);
  const found = steps.indexOf(review.stage ?? "");
  const activeIndex = found === -1 ? 0 : found;

  return (
    <>
      <PageHeader crumb={<Link href="/reviews">Reviews</Link>} title="Review in progress" />
      <div className="mx-auto flex max-w-[620px] flex-col items-center p-6 pt-12 text-center max-md:p-4 max-md:pt-8">
        <Badge size={52} />
        <h2 className="mt-5 font-sans text-[22px] font-semibold tracking-normal">Checking your document</h2>
        <p className="mt-1 text-[13px] text-navy/60">
          {review.document}, {review.standards.join(", ")}
        </p>

        <div className="mt-8 w-full text-left">
          <div className="flex items-center justify-between text-[12.5px] font-medium">
            <span aria-live="polite">{steps[activeIndex]}</span>
            <span className="text-fg-subtle">
              Step {activeIndex + 1} of {steps.length}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-pill bg-navy/10" role="progressbar" aria-label="Review in progress">
            <div className="h-full w-1/3 animate-pulse rounded-pill bg-teal motion-reduce:animate-none" />
          </div>

          <ol className="mt-5 overflow-hidden rounded-[10px] ring-1 ring-hairline">
            {steps.map((s, i) => {
              const done = i < activeIndex;
              const active = i === activeIndex;
              return (
                <li
                  key={s}
                  className={`flex items-center gap-3 border-t border-hairline px-4 py-3 text-[13px] first:border-t-0 ${
                    active ? "bg-teal-tint/60 font-medium" : done ? "" : "text-navy/50"
                  }`}
                >
                  {done ? (
                    <span className="flex size-[18px] items-center justify-center rounded-full bg-teal">
                      <Check size={11} strokeWidth={3} aria-hidden />
                    </span>
                  ) : active ? (
                    <LoaderCircle size={18} className="animate-spin text-teal-dark" aria-hidden />
                  ) : (
                    <span className="size-[18px] rounded-full ring-[1.5px] ring-navy/20" aria-hidden />
                  )}
                  {s}
                </li>
              );
            })}
          </ol>
        </div>

        <p className="mt-6 text-[12.5px] text-navy/55">
          This usually takes a few minutes. You can leave this page: the review keeps running and the results are saved to this project.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={async () => {
              if (!(await cancelReview(review.id))) return;
              toast("Review cancelled");
              router.push("/reviews");
            }}
            className={appButton("outline", "px-4 py-2")}
          >
            Cancel review
          </button>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ failed */

/** A failed review has no findings at all: a partial result is never shown as complete. */
function FailedReview({ review }: { review: ReviewDetail }) {
  const router = useRouter();
  const { cancelReview, retryReview, toast } = useApp();
  const [retrying, setRetrying] = useState(false);
  return (
    <>
      <PageHeader crumb={<Link href="/reviews">Reviews</Link>} title="Review not completed" />
      <div className="mx-auto flex max-w-[560px] flex-col items-center p-6 pt-12 text-center max-md:p-4 max-md:pt-8">
        <span className="flex size-12 items-center justify-center rounded-full bg-high-fg/10 text-high-fg">
          <CircleAlert size={22} aria-hidden />
        </span>
        <h2 className="mt-5 font-sans text-[22px] font-semibold tracking-normal">Subvera couldn&rsquo;t complete this review</h2>
        <p className="mt-1 text-[13px] text-navy/60">
          {review.document}, {review.standards.join(", ")}
        </p>
        <p className="mt-5 rounded-[10px] bg-mist px-4 py-3 text-[14px] leading-relaxed text-fg-muted">{review.error ?? "The review stopped before it finished."}</p>
        <p className="mt-4 text-[13px] text-fg-subtle">
          {review.canRetry
            ? "No findings were saved. Subvera still has the file, so you can run the check again."
            : "No findings were saved. Delete this review and start it again."}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={async () => {
              if (!(await cancelReview(review.id))) return;
              toast("Review deleted");
              router.push("/reviews");
            }}
            className={appButton("outline", "px-4 py-2")}
          >
            Delete review
          </button>
          {review.canRetry ? (
            <button
              type="button"
              disabled={retrying}
              aria-busy={retrying}
              onClick={async () => {
                setRetrying(true);
                if (await retryReview(review.id)) toast("Checking the document again");
                else setRetrying(false);
              }}
              className={appButton("primary", "px-4 py-2")}
            >
              {retrying ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <RotateCcw size={14} />} Retry check
            </button>
          ) : (
            <Link href="/reviews/new" className={appButton("primary", "px-4 py-2")}>
              Start a new review
            </Link>
          )}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ results */

type Filter = "all" | "undecided" | FindingKind;

function Results({ review }: { review: ReviewDetail }) {
  const router = useRouter();
  const { archiveReview, reopenReview, includeRemaining, toast } = useApp();
  const params = useSearchParams();
  const c = { nonCompliant: review.counts["non-compliant"], missing: review.counts.missing, compliant: review.counts.compliant };
  const archived = review.status === "Archived";

  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(Number(params.get("finding")) || null);
  const [busy, setBusy] = useState(false);

  const issues = review.findings.filter((f) => f.kind !== "compliant");
  const left = undecided(review.findings);
  const included = issues.filter((f) => f.commentSheet === "include").length;
  const excluded = issues.filter((f) => f.commentSheet === "exclude").length;

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return review.findings.filter(
      (f) =>
        (filter === "all" || (filter === "undecided" ? f.kind !== "compliant" && !f.commentSheet : f.kind === filter)) &&
        (!term || `${f.title} ${f.standard} ${f.clause} ${f.location} ${f.comment ?? ""}`.toLowerCase().includes(term)),
    );
  }, [review.findings, filter, q]);

  const open = review.findings.find((f) => f.id === openId) ?? null;
  const listedCompliant = review.findings.filter((f) => f.kind === "compliant").length;

  async function finish() {
    setBusy(true);
    if (await archiveReview(review.id)) router.push(`/reviews/${review.id}/archived`);
    else setBusy(false);
  }

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: c.nonCompliant + c.missing + c.compliant },
    ...(archived ? [] : [{ key: "undecided" as const, label: "To review", count: left.length }]),
    { key: "non-compliant", label: "Non-compliant", count: c.nonCompliant },
    { key: "missing", label: "Missing information", count: c.missing },
    { key: "compliant", label: "Compliant", count: c.compliant },
  ];

  return (
    <>
      <div className="print:hidden">
        <PageIntro
          eyebrow={
            <>
              <Link href={archived ? "/archive" : "/reviews"} className="underline-offset-4 hover:text-navy hover:underline">
                {archived ? "Archive" : "Reviews"}
              </Link>
              <span aria-hidden> / </span>
              {review.title}
              {review.revision && ` - Revision ${review.revision}`}
            </>
          }
          title="Findings"
          summary={`${review.docType}, checked against ${review.standards.join(", ")}.`}
          actions={
            archived ? (
              <>
                <Link href={`/archive/${review.id}`} className={appButton("outline", "h-9 px-3.5")}>
                  Open in archive
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    if (await reopenReview(review.id)) toast("Review reopened");
                  }}
                  className={appButton("primary", "h-9 px-3.5")}
                >
                  <RotateCcw size={14} /> Reopen review
                </button>
              </>
            ) : undefined
          }
        />

        <PageBody>
          <div className="flex flex-col gap-5">
            {archived && (
              <p className="rounded-[10px] border-l-2 border-teal bg-teal-tint/40 px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
                Archived on {formatDate(review.archivedAt)}. The report is read-only. Reopen the review to change notes or comment sheet choices.
              </p>
            )}

            {review.unreadablePages.length > 0 && (
              <p className="rounded-[10px] border-l-2 border-missing bg-missing-bg px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
                {unreadableNote(review.unreadablePages)}
              </p>
            )}

            {review.contentDeleted && (
              <p className="rounded-[10px] border-l-2 border-missing bg-missing-bg px-4 py-3 text-[13.5px] leading-relaxed text-fg-muted">
                The document and findings were deleted 30 days after the review started, as the retention policy requires. The review record and
                its history are kept.
              </p>
            )}

            <div className="grid grid-cols-3 gap-3 max-sm:gap-2">
              {(
                [
                  ["non-compliant", c.nonCompliant, "Need correction or justification"],
                  ["missing", c.missing, "Required content not found"],
                  ["compliant", c.compliant, "Requirements met in the document"],
                ] as const
              ).map(([kind, value, hint]) => (
                <Card key={kind} className="p-4 max-sm:p-3">
                  <p className="text-[13px] max-sm:text-[12px] max-sm:leading-tight">
                    <KindText kind={kind} short />
                  </p>
                  <p className="mt-2.5 font-display text-[28px] leading-none font-semibold tabular-nums max-sm:text-[24px]">{value}</p>
                  <p className="mt-1.5 text-[12.5px] text-fg-subtle max-sm:hidden">{hint}</p>
                </Card>
              ))}
            </div>

            <p className="rounded-[10px] bg-mist px-4 py-3 text-[13px] leading-[1.55] text-fg-muted">
              This summary supports your review. It does not confirm compliance. Check each finding against the source document. The
              responsible engineer keeps final approval.
            </p>
          </div>

          <section aria-labelledby="findings-title">
            <SectionTitle
              id="findings-title"
              title="Findings"
              hint={archived ? undefined : "Decide which non-compliant and missing findings go into the comment sheet."}
              action={issues.length > 0 && <DecisionProgress done={issues.length - left.length} total={issues.length} included={included} excluded={excluded} />}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <SearchField value={q} onChange={setQ} placeholder="Search findings, clauses or notes" />
              <FilterTabs label="Filter findings" options={filters} value={filter} onChange={setFilter} />
            </div>

            <div className={`mt-4 ${surface}`}>
              <div aria-hidden className={`hidden gap-x-5 border-b border-hairline px-5 py-2.5 text-[12.5px] text-fg-subtle lg:grid ${columns}`}>
                <span>Result</span>
                <span>Finding</span>
                <span>Clause</span>
                <span>Location</span>
                <span>Comment sheet</span>
                <span>
                  Note <span className="text-fg-subtle/80">(optional)</span>
                </span>
              </div>

              {visible.length === 0 ? (
                q.trim() ? (
                  <EmptyState title={`Nothing matches “${q.trim()}”`}>Try a clause number such as 6.3.2.</EmptyState>
                ) : (
                  <EmptyState title="Nothing left to review">Every non-compliant and missing finding has a decision.</EmptyState>
                )
              ) : (
                <ul className="divide-y divide-hairline">
                  {visible.map((f) => (
                    <li key={f.id}>
                      <FindingRow review={review} f={f} readOnly={archived} onOpen={() => setOpenId(f.id)} />
                    </li>
                  ))}
                </ul>
              )}

              {(filter === "compliant" || filter === "all") && c.compliant > listedCompliant && (
                <p className="rounded-b-[14px] border-t border-hairline bg-mist/50 px-5 py-3 text-[13px] text-fg-subtle">
                  Showing {listedCompliant} of {c.compliant} compliant checks. The full list is in the PDF report.
                </p>
              )}
            </div>

            {!archived && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={left.length === 0}
                  onClick={async () => {
                    if (await includeRemaining(review.id)) toast(`Included ${left.length} ${left.length === 1 ? "finding" : "findings"}`);
                  }}
                  className={appButton("outline", "h-10 px-4")}
                >
                  Include all remaining ({left.length})
                </button>
                <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                  <p role="status" className={`text-[13px] ${left.length ? "text-medium-fg" : "text-teal-dark"}`}>
                    {left.length
                      ? `${left.length} ${left.length === 1 ? "finding still needs" : "findings still need"} a decision`
                      : included
                        ? `Ready: ${included} ${included === 1 ? "finding goes" : "findings go"} into the comment sheet`
                        : "Ready: nothing goes into the comment sheet"}
                  </p>
                  <button
                    type="button"
                    disabled={left.length > 0 || busy}
                    aria-busy={busy}
                    onClick={finish}
                    className={appButton("primary", "h-10 px-4")}
                  >
                    {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Archive size={14} />} Finish and archive
                  </button>
                </div>
              </div>
            )}
          </section>
        </PageBody>
      </div>

      {open && (
        <FindingPanel key={open.id} review={review} finding={open} readOnly={archived} onOpen={setOpenId} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}

/** "2 of 5 reviewed" with a bar, and how the decided ones split. */
function DecisionProgress({ done, total, included, excluded }: { done: number; total: number; included: number; excluded: number }) {
  return (
    <div className="min-w-[250px] max-sm:w-full">
      <p className="flex items-baseline justify-between gap-4 text-[12.5px] whitespace-nowrap">
        <span className="font-semibold text-navy tabular-nums">
          {done} of {total} reviewed
        </span>
        <span className="text-fg-subtle tabular-nums">
          {included} included · {excluded} excluded
        </span>
      </p>
      <div
        className="mt-1.5 h-1 overflow-hidden rounded-full bg-navy/[0.08]"
        role="progressbar"
        aria-label="Findings reviewed"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className={`h-full rounded-full transition-[width] duration-300 ${done === total ? "bg-teal" : "bg-navy"}`} style={{ width: `${(done / total) * 100}%` }} />
      </div>
    </div>
  );
}

const columns = "lg:grid-cols-[130px_minmax(0,2fr)_120px_minmax(0,1.1fr)_150px_minmax(0,1.3fr)]";

/*
 * Desktop: result | finding | clause | location | comment sheet | note
 * Phone:   finding, then result and clause, then the comment sheet choice and the note
 */
function FindingRow({ review, f, readOnly, onOpen }: { review: ReviewDetail; f: Finding; readOnly: boolean; onOpen: () => void }) {
  const ok = f.kind === "compliant";
  const out = f.commentSheet === "exclude";
  return (
    <div className={`grid grid-cols-1 items-center gap-x-5 gap-y-2 px-5 py-3 text-[14px] ${columns} ${out ? "bg-mist/70" : ""}`}>
      <span className={`text-[13px] max-lg:order-2 ${out ? "opacity-70" : ""}`}>
        <KindText kind={f.kind} short />
      </span>
      <span className="min-w-0 max-lg:order-1">
        <button
          type="button"
          onClick={onOpen}
          className={`block max-w-full text-left leading-snug underline-offset-4 hover:underline lg:truncate ${
            out ? "font-medium text-fg-subtle line-through" : ok ? "text-fg-muted" : "font-medium"
          }`}
        >
          {f.title}
        </button>
        {out && <span className="mt-1 inline-block rounded-[5px] bg-navy/[0.06] px-1.5 py-0.5 text-[11.5px] text-fg-subtle">Not in comment sheet</span>}
      </span>
      <span className={`max-lg:order-3 ${out ? "opacity-60" : ""}`}>
        <ClauseRef standard={f.standard} clause={f.clause} />
      </span>
      <span className={`truncate text-[13.5px] max-lg:hidden ${out ? "text-fg-subtle" : "text-fg-muted"}`} title={f.location}>
        {f.location}
      </span>
      <span className="max-lg:order-4">
        <CommentSheetChoice review={review} f={f} readOnly={readOnly} />
      </span>
      <span className="max-lg:order-5">
        <NoteField review={review} f={f} readOnly={readOnly} />
      </span>
    </div>
  );
}

/** Include or exclude a non-compliant or missing finding. Compliant findings never go into the comment sheet. */
function CommentSheetChoice({ review, f, readOnly }: { review: ReviewDetail; f: Finding; readOnly: boolean }) {
  const { updateFinding } = useApp();
  if (f.kind === "compliant") return <span className="text-fg-subtle max-lg:hidden" aria-label="Not applicable">—</span>;
  if (readOnly) {
    const out = f.commentSheet === "exclude";
    return <span className={`text-[13px] ${out ? "text-fg-subtle" : "font-medium text-navy"}`}>{out ? "Excluded" : "Included"}</span>;
  }

  const choose = (choice: CommentSheetChoiceValue) => updateFinding(review.id, f.id, { commentSheet: f.commentSheet === choice ? null : choice });
  const segment = (choice: CommentSheetChoiceValue, label: string, on: string) => (
    <button
      type="button"
      aria-pressed={f.commentSheet === choice}
      onClick={() => choose(choice)}
      className={`h-8 flex-1 px-3 text-[13px] font-medium transition-colors ${f.commentSheet === choice ? on : "bg-white text-navy hover:bg-mist"}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div role="group" aria-label={`Comment sheet: ${f.title}`} className="flex w-[140px] overflow-hidden rounded-[8px] ring-1 ring-edge">
        {segment("include", "Include", "bg-navy text-white")}
        <span className="w-px bg-edge" aria-hidden />
        {segment("exclude", "Exclude", "bg-fg-muted text-white")}
      </div>
      {!f.commentSheet && <p className="mt-1 text-[11.5px] font-medium text-medium-fg">Needs a decision</p>}
    </div>
  );
}

/** The engineer's note. Saved when the field loses focus or on Enter. */
function NoteField({ review, f, readOnly }: { review: ReviewDetail; f: Finding; readOnly: boolean }) {
  const { updateFinding, toast } = useApp();
  if (readOnly) return <span className="block truncate text-[13px] text-fg-muted" title={f.comment ?? undefined}>{f.comment || "—"}</span>;

  async function save(value: string) {
    const next = value.trim();
    if (next === (f.comment ?? "")) return;
    if (await updateFinding(review.id, f.id, { comment: next })) toast(next ? "Note saved" : "Note removed");
  }

  return (
    <input
      // Remount when the saved note changes, so the field always starts from what the server has.
      key={f.comment ?? ""}
      defaultValue={f.comment ?? ""}
      onBlur={(e) => save(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      placeholder="Add a note"
      aria-label={`Note: ${f.title}`}
      maxLength={2000}
      className="h-9 w-full rounded-[8px] bg-white px-2.5 text-[13.5px] ring-1 ring-edge outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-teal"
    />
  );
}

/* ------------------------------------------------------------ detail panel */

/*
 * One finding at a time. The previous and next arrows step through the non-compliant and missing findings
 * in table order. The comment sheet decision saves when it's clicked, like the table; the note saves on
 * Save and close or when moving to another finding.
 */
function FindingPanel({
  review,
  finding,
  readOnly,
  onOpen,
  onClose,
}: {
  review: ReviewDetail;
  finding: Finding;
  readOnly: boolean;
  onOpen: (id: number) => void;
  onClose: () => void;
}) {
  const { updateFinding, toast } = useApp();
  const [comment, setComment] = useState(finding.comment ?? "");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const unsaved = !readOnly && comment.trim() !== (finding.comment ?? "");
  const issue = finding.kind !== "compliant";
  const flagged = review.findings.filter((f) => f.kind !== "compliant");
  const at = flagged.findIndex((f) => f.id === finding.id);
  const missing = finding.kind === "missing";
  const structured = finding.documentSays || finding.standardRequires || finding.check;

  async function saveNote() {
    if (!unsaved) return true;
    setSaving(true);
    const ok = await updateFinding(review.id, finding.id, { comment: comment.trim() });
    setSaving(false);
    if (ok) toast(comment.trim() ? "Note saved" : "Note removed");
    return ok;
  }

  async function move(step: number) {
    const next = flagged[at + step];
    if (next && (await saveNote())) onOpen(next.id);
  }

  const requestClose = () => (unsaved ? setConfirming(true) : onClose());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (unsaved ? setConfirming(true) : onClose());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unsaved, onClose]);

  const arrow = (step: number, label: string, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      onClick={() => move(step)}
      disabled={!flagged[at + step] || saving}
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-[8px] ring-1 ring-edge transition-colors hover:bg-mist disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <Icon size={16} />
    </button>
  );

  return (
    <div className="fixed inset-0 z-40 print:hidden" role="dialog" aria-modal="true" aria-label={finding.title}>
      <button aria-label="Close" className="absolute inset-0 bg-navy/20" onClick={requestClose} />
      <aside className="absolute inset-y-0 right-0 flex w-[520px] max-w-full flex-col bg-white shadow-[-20px_0_60px_-20px_rgba(14,42,71,.35)]">
        <div className="flex items-center gap-3 border-b border-hairline px-5 py-3.5">
          <span className="flex items-center gap-2 text-[13px] font-medium">
            <KindDot kind={finding.kind} />
            {kindLabel(finding.kind)}
          </span>
          {/* On the right, so the arrows stay put while the result label changes width. */}
          {issue && at >= 0 && (
            <span className="ml-auto flex items-center gap-3">
              <span className="text-[12.5px] text-fg-subtle tabular-nums">
                {at + 1} of {flagged.length} flagged
              </span>
              <span className="flex gap-1.5">
                {arrow(-1, "Previous flagged finding", ChevronLeft)}
                {arrow(1, "Next flagged finding", ChevronRight)}
              </span>
              <span className="h-5 w-px bg-hairline" aria-hidden />
            </span>
          )}
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className={`flex size-8 items-center justify-center rounded-[8px] hover:bg-mist ${issue && at >= 0 ? "" : "ml-auto"}`}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <h2 className="font-sans text-[19px] leading-snug font-semibold tracking-normal">{finding.title}</h2>

          {structured ? (
            <dl className="mt-4 flex flex-col gap-3.5 text-[14px] leading-[1.6]">
              {[
                ["Document says", finding.documentSays || (missing ? "Not stated" : "")],
                ["Standard requires", finding.standardRequires],
                ["Check", finding.check],
              ]
                .filter(([, v]) => v)
                .map(([label, v]) => (
                  <div key={label}>
                    <dt className="text-[12.5px] font-semibold text-fg-muted">{label}</dt>
                    <dd className="mt-0.5 text-fg">{v}</dd>
                  </div>
                ))}
            </dl>
          ) : (
            finding.detail && <p className="mt-3 text-[14px] leading-[1.6] text-fg-muted">{finding.detail}</p>
          )}

          <div className="mt-5 rounded-[10px] bg-mist p-4 text-[13px]">
            <p className="text-fg-subtle">Clause</p>
            <p className="mt-1">
              <ClauseRef standard={finding.standard} clause={finding.clause} />
            </p>
            {finding.section && <p className="mt-1.5 text-fg-muted">{finding.section}</p>}
            <p className="mt-3.5 text-fg-subtle">{missing ? "Where it is expected" : "Location in the document"}</p>
            <p className="mt-0.5 font-semibold">{finding.location}</p>
          </div>

          {issue && (
            <div className="mt-5">
              <p className="text-[13px] font-semibold">Comment sheet</p>
              <div className="mt-2">
                <CommentSheetChoice review={review} f={finding} readOnly={readOnly} />
              </div>
              <p className="mt-1.5 text-[12.5px] text-fg-subtle">Included findings go into the comment sheet with their finding, clause and location.</p>
            </div>
          )}

          <label className="mt-5 block text-[13px]">
            <span className="font-semibold">Note</span> <span className="text-fg-subtle">(optional)</span>
            <span className="mt-0.5 block text-fg-subtle">For the review record. Notes aren’t added to the comment sheet.</span>
            {readOnly ? (
              <p className="mt-2 rounded-[8px] bg-mist px-3 py-2.5 text-[14px] leading-relaxed text-fg-muted">{finding.comment || "No note."}</p>
            ) : (
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="For example, waived on a previous project, or discussed with the design team."
                className="mt-2 w-full resize-y rounded-[8px] bg-white px-3 py-2 text-[14px] ring-1 ring-edge outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-teal"
              />
            )}
          </label>
        </div>

        {confirming ? (
          <div role="alertdialog" aria-label="Unsaved note" className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-[#FDF3E1] px-5 py-3.5">
            <p className="text-[13.5px] font-medium text-medium-fg">Your note hasn’t been saved.</p>
            <span className="flex gap-2">
              <button type="button" onClick={onClose} className={appButton("ghost", "px-3.5 py-2")}>
                Discard it
              </button>
              <button
                type="button"
                autoFocus
                onClick={async () => {
                  if (await saveNote()) onClose();
                }}
                className={appButton("primary", "px-3.5 py-2")}
              >
                Save and close
              </button>
            </span>
          </div>
        ) : (
          <div className="flex justify-end gap-2 border-t border-hairline px-5 py-3.5">
            <button type="button" onClick={requestClose} className={appButton("ghost", "px-4 py-2")}>
              Close
            </button>
            {!readOnly && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (await saveNote()) onClose();
                }}
                className={appButton("primary", "px-4 py-2")}
              >
                Save and close
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
