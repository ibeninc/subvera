"use client";

import { useEffect, useRef, useState } from "react";

type Tip = { left: number; top: number; width: number };

/**
 * The document title with its revision tag. On wide screens the title truncates; hovering it, or focusing the
 * row's link, then shows the whole name (GSC Rev02). The tip is fixed-position so the list's rounded, clipped
 * surface can't cut it off, and it only appears when the name really is cut short.
 */
export function DocTitle({ r, className = "" }: { r: { document: string; title: string; revision: string }; className?: string }) {
  const text = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  function show() {
    const el = text.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const box = el.getBoundingClientRect();
    const next = { left: box.left, top: box.bottom + 6, width: Math.min(480, window.innerWidth - box.left - 16) };
    // Mouse moves arrive constantly; keep the tip that's showing rather than re-rendering each time.
    setTip((t) => t ?? next);
  }

  /*
   * The row's link wraps this title and stretches over the whole row (::after), so the pointer is always over
   * the link, never the title. Listen on the link: show while the pointer is over the title's box, or while the
   * link has keyboard focus. Scrolling hides the tip.
   */
  useEffect(() => {
    const link = text.current?.closest("a");
    const hide = () => setTip(null);
    const move = (e: MouseEvent) => {
      const box = text.current?.getBoundingClientRect();
      const over = box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      if (over) show();
      else hide();
    };
    link?.addEventListener("mousemove", move);
    link?.addEventListener("mouseleave", hide);
    link?.addEventListener("focus", show);
    link?.addEventListener("blur", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      link?.removeEventListener("mousemove", move);
      link?.removeEventListener("mouseleave", hide);
      link?.removeEventListener("focus", show);
      link?.removeEventListener("blur", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  return (
    <span
      // Where nothing covers the title, hovering it directly works too.
      onMouseEnter={show}
      onMouseLeave={() => setTip(null)}
      className={`flex min-w-0 items-center gap-2 ${className}`}
    >
      <span ref={text} className="leading-snug font-medium underline-offset-4 group-hover:underline lg:truncate">
        {r.title}
      </span>
      {r.revision && <span className="shrink-0 rounded-[5px] bg-navy/[0.06] px-1.5 py-0.5 text-[11.5px] font-medium text-fg-muted">Rev {r.revision}</span>}
      {tip && (
        <span
          role="tooltip"
          style={{ left: tip.left, top: tip.top, maxWidth: tip.width }}
          className="pointer-events-none fixed z-50 rounded-[8px] bg-navy px-3 py-2 text-[13px] leading-snug font-medium break-words text-white shadow-[0_8px_24px_-8px_rgba(14,42,71,.45)]"
        >
          {r.title}
          {r.revision && ` · Rev ${r.revision}`}
          <span className="mt-0.5 block text-[12px] font-normal text-white/70">{r.document}</span>
        </span>
      )}
    </span>
  );
}
