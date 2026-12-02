"use client";

import Link from "next/link";
import { ChevronRight, LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app/AppContext";
import { EmptyState, FileTile, FilterTabs, PageBody, PageIntro, Pagination, SearchField } from "@/components/app/kit";
import { DocTitle, Person, ResultsSummary, StatusPill, appButton, shortDate, surface } from "@/components/app/ui";
import { type Review } from "@/lib/data";

const PAGE_SIZE = 10;

/*
 * Reviews in progress: being checked, waiting for the engineer's decisions, or failed. Finished reviews
 * are archived and live on the archive page.
 */
const FILTERS = [
  { key: "all", label: "All", test: () => true },
  { key: "running", label: "Checking", test: (r: Review) => r.status === "Running" },
  { key: "review", label: "To review", test: (r: Review) => r.status === "Complete" },
  { key: "failed", label: "Failed", test: (r: Review) => r.status === "Failed" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const columns = "lg:grid-cols-[minmax(0,1fr)_220px_140px_150px_80px_16px]";

export function ReviewsList() {
  const { reviews: all } = useApp();
  // Newest change first, so the review someone just worked on is at the top.
  const reviews = all.filter((r) => r.status !== "Archived").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [page, setPage] = useState(1);

  const query = q.trim().toLowerCase();
  const matches = reviews.filter((r) => `${r.document} ${r.docType} ${r.standards.join(" ")}`.toLowerCase().includes(query));
  const test: (r: Review) => boolean = FILTERS.find((f) => f.key === filter)!.test;
  const list = matches.filter(test);
  const current = Math.min(page, Math.max(1, Math.ceil(list.length / PAGE_SIZE)));
  const rows = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <PageIntro
        eyebrow="Reviews"
        title="Reviews in progress"
        summary={
          <>
            Decide which findings go into each comment sheet. Finished reviews move to the{" "}
            <Link href="/archive" className="font-medium text-navy underline underline-offset-4">
              archive
            </Link>
            .
          </>
        }
        actions={
          <Link href="/reviews/new" className={appButton("primary", "h-9 px-3.5")}>
            <Plus size={15} strokeWidth={2} /> New review
          </Link>
        }
      />

      <PageBody>
        <section aria-label="Reviews">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchField
              value={q}
              onChange={(v) => {
                setQ(v);
                setPage(1);
              }}
              placeholder="Search by document, type or standard"
            />
            <FilterTabs
              label="Filter reviews"
              options={FILTERS.map((f) => ({ key: f.key, label: f.label, count: matches.filter(f.test as (r: Review) => boolean).length }))}
              value={filter}
              onChange={(k) => {
                setFilter(k);
                setPage(1);
              }}
            />
          </div>

          <div className={`mt-4 ${surface}`}>
            <div aria-hidden className={`hidden gap-x-6 border-b border-hairline px-5 py-2.5 text-[12.5px] text-fg-subtle lg:grid ${columns}`}>
              <span>Document</span>
              <span>Results</span>
              <span>Status</span>
              <span>Reviewer</span>
              <span className="text-right">Updated</span>
              <span />
            </div>

            {rows.length === 0 ? (
              query ? (
                <EmptyState title={`Nothing matches “${q.trim()}”`}>Try part of a document name, a type like &ldquo;FAT&rdquo;, or a standard.</EmptyState>
              ) : (
                <EmptyState
                  title="Nothing in progress"
                  action={
                    <Link href="/archive" className={appButton("outline", "h-9 px-3.5")}>
                      Open the archive
                    </Link>
                  }
                >
                  Reviews you start appear here until you archive them.
                </EmptyState>
              )
            ) : (
              <ul className="divide-y divide-hairline">
                {rows.map((r) => (
                  <li key={r.id}>
                    <ReviewRow r={r} />
                  </li>
                ))}
              </ul>
            )}

            <Pagination page={current} pageSize={PAGE_SIZE} total={list.length} onPage={setPage} noun="reviews" />
          </div>
        </section>
      </PageBody>
    </>
  );
}

/*
 * Desktop: document | results | status | reviewer | updated | chevron
 * Phone:   file tile, name and type, then results and status on one line
 * The document name is the row's link, stretched over the whole row, so Retry check can sit inside it.
 */
function ReviewRow({ r }: { r: Review }) {
  const { findPerson, retryReview, toast } = useApp();
  const [retrying, setRetrying] = useState(false);
  const issues = r.counts["non-compliant"] + r.counts.missing;
  const allDecided = issues > 0 && r.decided === issues;

  const status =
    r.status === "Running" ? (
      <StatusPill tone="neutral">
        <LoaderCircle size={11} className="-ml-0.5 animate-spin motion-reduce:animate-none" aria-hidden />
        Checking
      </StatusPill>
    ) : r.status === "Failed" ? (
      <span className="flex flex-col items-start gap-1">
        <StatusPill tone="red">Failed</StatusPill>
        {r.canRetry && (
          <button
            type="button"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              if (await retryReview(r.id)) toast("Checking the document again");
              else setRetrying(false);
            }}
            className="relative z-10 text-[12.5px] font-medium text-[#1D4ED8] underline underline-offset-4 hover:text-navy disabled:opacity-60"
          >
            {retrying ? "Retrying…" : "Retry check"}
          </button>
        )}
      </span>
    ) : (
      <span className="flex flex-col items-start gap-1">
        <StatusPill tone={allDecided ? "teal" : "amber"}>{allDecided ? "Ready to archive" : "To review"}</StatusPill>
        {issues > 0 && (
          <span className="text-[12px] text-fg-subtle tabular-nums">
            {r.decided} of {issues} decided
          </span>
        )}
      </span>
    );

  const results =
    r.status === "Running" ? (
      <span className="text-[13px] text-fg-muted">Checking document…</span>
    ) : r.status === "Failed" ? (
      <span className="text-[13px] text-fg-muted">Check didn&rsquo;t complete</span>
    ) : (
      <ResultsSummary r={r} words />
    );

  return (
    <div
      className={`group relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 px-5 py-4 text-[14px] transition-colors duration-150 hover:bg-mist/60 lg:gap-x-6 ${columns}`}
    >
      <span className="col-span-2 flex min-w-0 items-center gap-3.5 lg:col-span-1">
        <FileTile />
        <span className="min-w-0">
          <Link href={`/reviews/${r.id}`} className="block after:absolute after:inset-0 after:content-['']">
            <DocTitle r={r} />
          </Link>
          {/* Type and standard always show in full (client v2 feedback); only a long file name is shortened. */}
          <span className="mt-0.5 block text-[13px] leading-snug text-fg-subtle">
            {r.docType}, {r.standards.join(", ")}
            <span className="lg:hidden">, {shortDate(r.updatedAt) === "Today" ? "today" : shortDate(r.updatedAt)}</span>
          </span>
        </span>
      </span>

      {/* phone: results and status share a line under the name */}
      <span className="col-span-2 flex items-end justify-between gap-4 pl-[50px] lg:hidden">
        {results}
        {status}
      </span>

      <span className="max-lg:hidden">{results}</span>
      <span className="max-lg:hidden">{status}</span>
      <span className="text-[13.5px] max-lg:hidden">
        <Person person={findPerson(r.reviewedBy)} full />
      </span>
      <span className="text-right text-[13.5px] text-fg-muted tabular-nums max-lg:hidden">{shortDate(r.updatedAt)}</span>
      <ChevronRight size={16} className="text-fg-subtle transition-transform group-hover:translate-x-0.5 max-lg:hidden" aria-hidden />
    </div>
  );
}
