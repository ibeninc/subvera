"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Download, LoaderCircle } from "lucide-react";
import { useApp, useReview } from "@/components/app/AppContext";
import { useReportActions } from "@/components/app/report";
import { ClauseRef, PageHeader, appButton, surface } from "@/components/app/ui";
import { formatDate, inCommentSheet, type ReviewDetail } from "@/lib/data";

/*
 * Shown straight after Finish and archive, so the engineer can download the comment sheet without
 * going to find the review in the archive.
 */
export function ReviewArchived() {
  const { id } = useParams<{ id: string }>();
  const review = useReview(Number(id));

  if (review === undefined) {
    return (
      <>
        <PageHeader crumb={<Link href="/archive">Archive</Link>} title="Review archived" />
        <p className="flex items-center gap-2 p-6 text-[13.5px] text-fg-muted">
          <LoaderCircle size={15} className="animate-spin text-teal-dark motion-reduce:animate-none" aria-hidden /> Loading the review
        </p>
      </>
    );
  }

  if (!review || review.status !== "Archived") {
    return (
      <>
        <PageHeader crumb={<Link href="/reviews">Reviews</Link>} title={review ? "Not archived" : "Review not found"} />
        <div className="p-6 text-[13.5px] text-navy/60">
          {review ? "This review isn't archived. " : "This review doesn't exist, or it was deleted. "}
          <Link href={review ? `/reviews/${review.id}` : "/reviews"} className="font-medium text-navy underline">
            {review ? "Go to the review" : "Go to all reviews"}
          </Link>
          .
        </div>
      </>
    );
  }

  return <Archived review={review} />;
}

function Archived({ review }: { review: ReviewDetail }) {
  const { findPerson } = useApp();
  const actions = useReportActions(review);
  const included = inCommentSheet(review.findings);
  const excluded = review.findings.filter((f) => f.commentSheet === "exclude").length;
  const archiver = findPerson(review.archivedBy);
  const findings = (n: number) => `${n} ${n === 1 ? "finding" : "findings"}`;

  return (
    <div className="mx-auto max-w-[680px] p-6 pt-12 max-md:p-4 max-md:pt-8">
      <span className="flex size-11 items-center justify-center rounded-full bg-teal-tint text-teal-dark">
        <Check size={20} strokeWidth={2.5} aria-hidden />
      </span>
      <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em]">Review archived</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-fg-muted">
        {included.length === 0 ? "Nothing is in the comment sheet." : `${findings(included.length)} ${included.length === 1 ? "is" : "are"} in the comment sheet.`}
        {excluded > 0 && ` ${findings(excluded)} ${excluded === 1 ? "was" : "were"} left out and kept in the archived review with any notes.`}
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={actions.commentSheet} className={appButton("primary", "h-10 px-4")}>
          <Download size={15} /> Download comment sheet
        </button>
        <Link href={`/archive/${review.id}`} className={appButton("outline", "h-10 px-4")}>
          View archived review
        </Link>
        <button type="button" onClick={actions.commentSheetCsv} className={appButton("ghost", "h-10 px-3")}>
          Download as CSV
        </button>
      </div>

      {included.length > 0 && (
        <section aria-labelledby="in-sheet" className={`mt-8 ${surface}`}>
          <h2 id="in-sheet" className="flex items-baseline gap-2 border-b border-hairline px-5 py-3.5 text-[14px] font-semibold">
            In the comment sheet <span className="text-[13px] font-normal text-fg-subtle tabular-nums">{findings(included.length)}</span>
          </h2>
          <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_130px_minmax(0,0.8fr)] gap-x-5 border-b border-hairline px-5 py-2 text-[12.5px] text-fg-subtle sm:grid">
            <span>Finding</span>
            <span>Clause</span>
            <span>Location</span>
          </div>
          <ul className="divide-y divide-hairline">
            {included.map((f) => (
              <li key={f.id} className="grid grid-cols-1 gap-x-5 gap-y-1.5 px-5 py-3 text-[13.5px] sm:grid-cols-[minmax(0,1fr)_130px_minmax(0,0.8fr)] sm:items-center">
                <span className="min-w-0 font-medium sm:truncate" title={f.title}>
                  {f.title}
                </span>
                <span>
                  <ClauseRef standard={f.standard} clause={f.clause} />
                </span>
                <span className="truncate text-fg-muted" title={f.location}>
                  {f.location}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-6 text-[13px] leading-relaxed text-fg-subtle">
        Archived {formatDate(review.archivedAt)}
        {archiver ? ` by ${archiver.name}` : ""}. Notes and exclusions stay with the archived review. You can download the comment sheet again from the
        archive at any time.
      </p>
    </div>
  );
}
