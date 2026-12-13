"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { ApiError, api, clearToken, download, getToken } from "@/lib/api";
import { docName, appButton } from "@/components/app/ui";
import { Logo } from "@/components/ui/Logo";
import {
  sameRevision,
  type Badges,
  type CommentSheetChoice,
  type Finding,
  type Person,
  type Project,
  type Review,
  type ReviewDetail,
  type Standard,
  type UserId,
} from "@/lib/data";

/*
 * App state, loaded from the Subvera backend (lib/api.ts). Mutations call the API and then update the
 * local copy from what it returns, so the screens always show what the server has.
 */

export type Draft = {
  /** Document category tag, e.g. PREMISE. */
  category: string;
  /** Document type tag, e.g. PREMISE_UMB. */
  docType: string;
  /** Metadata group key -> the visible tags picked in it. Reset when the document type changes. */
  selections: Record<string, string[]>;
  standards: string[];
  file: File | null;
};

const emptyDraft = (standards: string[] = []): Draft => ({ category: "", docType: "", selections: {}, standards, file: null });

/**
 * The project defaults a new review starts with: only those this person can use. A default whose licence
 * lapsed, or that they hold no seat for, shows locked instead of ticked (GSC Rev02).
 */
function usableDefaults(project: Project | undefined, standards: Standard[]) {
  if (!project) return [];
  return project.standards.filter((name) => standards.some((s) => s.standard === name && !s.lockedReason));
}

type Ctx = {
  /** The signed-in engineer. */
  me: Person;
  /** The project the sidebar has selected. Everything below is scoped to it. */
  project: Project;
  projects: Project[];
  /** Everyone who has been on the current project, including former members. */
  people: Person[];
  findPerson: (id?: UserId | null) => Person | undefined;
  /** Approved check-lists loaded on the backend, each saying whether this person can use it. */
  standards: Standard[];
  /** The signed-in person's company. */
  organisation: string;
  /** Company admins manage project settings, members and licences. */
  isAdmin: boolean;
  /** Sidebar counts: licences expiring and expired, licences waiting for Subvera. */
  badges: Badges;
  /** Reload the sidebar counts, the standards (and what's locked) and the projects after an admin change. */
  refresh: () => Promise<void>;
  switchProject: (id: number) => void;
  updateProject: (patch: Partial<Pick<Project, "name" | "number" | "operator" | "standards">>) => Promise<boolean>;
  removeMember: (id: UserId) => Promise<boolean>;

  draft: Draft;
  /** Changes whenever the draft is reset, so the wizard can start again from step one. */
  draftVersion: number;
  updateDraft: (patch: Partial<Draft>) => void;
  /** Clears the draft back to the project's defaults. */
  resetDraft: () => void;

  /** Reviews in the current project, newest first. */
  reviews: Review[];
  /** A review of this exact revision in the current project, if there is one. */
  findReviewOf: (fileName: string) => Review | undefined;
  /** Uploads the draft and starts a review. Throws ApiError so the wizard can show what's wrong. */
  startReview: () => Promise<number>;
  /** Reviews loaded in full: undefined while loading, null when not found. Use useReview(). */
  details: Record<number, ReviewDetail | null>;
  loadReview: (id: number) => Promise<void>;
  cancelReview: (id: number) => Promise<boolean>;
  /** Saves the note and/or the comment sheet decision (null undoes a decision). */
  updateFinding: (reviewId: number, findingId: number, patch: { comment?: string; commentSheet?: CommentSheetChoice | null }) => Promise<boolean>;
  /** Includes every non-compliant and missing finding that has no decision yet. */
  includeRemaining: (reviewId: number) => Promise<boolean>;
  archiveReview: (id: number) => Promise<boolean>;
  reopenReview: (id: number) => Promise<boolean>;
  /** The comment sheet as Excel (the client's template) or CSV. Same rows either way. */
  exportCommentSheet: (review: Review, format?: "xlsx" | "csv") => Promise<boolean>;
  /** Check a failed review again with the file it still has. */
  retryReview: (id: number) => Promise<boolean>;
  downloadReport: (review: Review) => Promise<boolean>;

  signOut: () => void;
  toast: (message: string, tone?: "success" | "error") => void;
};

const AppCtx = createContext<Ctx | null>(null);
const PROJECT_KEY = "subvera.project";

type Session = { me: Person; organisation: string; badges: Badges; projects: Project[]; standards: Standard[] };

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  // Which project `people` and `reviews` belong to, so a switch never shows the old project's data.
  const [loadedProject, setLoadedProject] = useState<number | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [details, setDetails] = useState<Record<number, ReviewDetail | null>>({});
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [draftVersion, setDraftVersion] = useState(0);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: "success" | "error" } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((text: string, tone: "success" | "error" = "success") => {
    setToastMsg({ text, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), tone === "error" ? 5000 : 2600);
  }, []);

  /** A signed-out user goes back to sign in; anything else is shown as an error toast. */
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) return router.replace("/sign-in");
      toast(e instanceof ApiError ? e.message : "Something went wrong. Try again.", "error");
    },
    [router, toast],
  );

  // The token lives in browser storage, so the sign-in check and first load run in the browser only.
  useEffect(() => {
    if (!getToken()) {
      router.replace("/sign-in");
      return;
    }
    let cancelled = false;
    Promise.all([
      api<{ user: Person; organisation: string; badges: Badges }>("/auth/me"),
      api<{ projects: Project[] }>("/projects"),
      api<{ standards: Standard[] }>("/standards"),
    ])
      .then(([me, p, s]) => {
        if (cancelled) return;
        setSession({ me: me.user, organisation: me.organisation, badges: me.badges ?? {}, projects: p.projects, standards: s.standards });
        const first = p.projects.find((x) => x.id === savedProject()) ?? p.projects[0];
        if (first) {
          setProjectId(first.id);
          setDraft(emptyDraft(usableDefaults(first, s.standards)));
        }
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) router.replace("/sign-in");
        else setFailure(e instanceof ApiError ? e.message : "Subvera couldn’t load your workspace.");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  // The selected project's people and reviews.
  useEffect(() => {
    if (projectId === null) return;
    let cancelled = false;
    Promise.all([
      api<{ project: Project; people: Person[] }>(`/projects/${projectId}`),
      api<{ reviews: Review[] }>(`/reviews?project_id=${projectId}`),
    ])
      .then(([d, r]) => {
        if (cancelled) return;
        setPeople(d.people);
        setReviews(r.reviews);
        setLoadedProject(projectId);
      })
      .catch((e) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [projectId, fail]);

  // Keep the list (and the sidebar counts) current while something is being checked.
  const anyRunning = reviews.some((r) => r.status === "Running");
  useEffect(() => {
    if (!anyRunning || projectId === null) return;
    // A request still in flight when the project changes must not overwrite the new project's list.
    let active = true;
    const t = setInterval(() => {
      api<{ reviews: Review[] }>(`/reviews?project_id=${projectId}`)
        .then((r) => active && setReviews(r.reviews))
        .catch(() => {});
    }, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [anyRunning, projectId]);

  // Stable, so screens can use it in effects without re-running them on every change.
  const updateDraft = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);

  /*
   * Next.js keeps a visited route mounted but hidden, so the wizard can outlive a reset. Bumping the
   * version remounts it at step one instead of leaving it on a later step with an empty draft.
   */
  const freshDraft = useCallback((standards: string[]) => {
    setDraft(emptyDraft(standards));
    setDraftVersion((v) => v + 1);
  }, []);

  /** Badges, standards and projects again, after a change an admin made (licences, add-ons, members). */
  const refresh = useCallback(async () => {
    try {
      const [me, p, s] = await Promise.all([
        api<{ user: Person; organisation: string; badges: Badges }>("/auth/me"),
        api<{ projects: Project[] }>("/projects"),
        api<{ standards: Standard[] }>("/standards"),
      ]);
      setSession((old) => old && { ...old, me: me.user, badges: me.badges ?? {}, projects: p.projects, standards: s.standards });
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  /** Store a review the API returned, in the detail cache and in the current project's list. */
  const storeReview = useCallback(
    (r: ReviewDetail) => {
      setDetails((d) => ({ ...d, [r.id]: r }));
      if (r.projectId !== projectId) return;
      setReviews((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [r, ...rs]));
    },
    [projectId],
  );

  const loadReview = useCallback(
    async (id: number) => {
      try {
        const { review } = await api<{ review: ReviewDetail }>(`/reviews/${id}`);
        storeReview(review);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) setDetails((d) => ({ ...d, [id]: null }));
        else fail(e);
      }
    },
    [storeReview, fail],
  );

  const ready = session !== null && projectId !== null && loadedProject === projectId;

  const value = useMemo<Ctx | null>(() => {
    if (!session || projectId === null || loadedProject !== projectId) return null;
    const project = session.projects.find((p) => p.id === projectId) ?? session.projects[0];

    /** Run an API call; on failure show why and return false. */
    async function act(fn: () => Promise<unknown>) {
      try {
        await fn();
        return true;
      } catch (e) {
        fail(e);
        return false;
      }
    }

    const replaceProject = (next: Project) =>
      setSession((s) => s && { ...s, projects: s.projects.map((p) => (p.id === next.id ? next : p)) });

    const reviewAction = (id: number, path: string, method: string, json?: unknown) =>
      act(async () => storeReview((await api<{ review: ReviewDetail }>(`/reviews/${id}${path}`, { method, json })).review));

    return {
      me: session.me,
      project,
      projects: session.projects,
      people,
      findPerson: (id) => people.find((p) => p.id === id) ?? (id === session.me.id ? session.me : undefined),
      standards: session.standards,
      organisation: session.organisation,
      isAdmin: session.me.role === "admin",
      badges: session.badges,
      refresh,
      switchProject: (id) => {
        const next = session.projects.find((p) => p.id === id);
        if (!next) return;
        try {
          localStorage.setItem(PROJECT_KEY, String(id));
        } catch {}
        setProjectId(id);
        freshDraft(usableDefaults(next, session.standards));
      },
      updateProject: (patch) =>
        act(async () => {
          const { project: next } = await api<{ project: Project }>(`/projects/${project.id}`, { method: "PATCH", json: patch });
          replaceProject(next);
          // New defaults apply to the next review someone starts.
          if (patch.standards) setDraft((d) => ({ ...d, standards: usableDefaults(next, session.standards) }));
        }),
      removeMember: (id) =>
        act(async () => replaceProject((await api<{ project: Project }>(`/projects/${project.id}/members/${id}`, { method: "DELETE" })).project)),

      draft,
      draftVersion,
      updateDraft,
      resetDraft: () => freshDraft(usableDefaults(project, session.standards)),

      reviews,
      findReviewOf: (fileName) => reviews.find((r) => sameRevision(r.document, fileName)),
      startReview: async () => {
        const form = new FormData();
        form.set("project_id", String(project.id));
        form.set("document_type", draft.docType);
        form.set("selections", JSON.stringify(draft.selections));
        // Locked standards are never sent; the server would refuse them anyway.
        const usable = draft.standards.filter((name) => session.standards.some((s) => s.standard === name && !s.lockedReason));
        form.set("standards", JSON.stringify(usable));
        if (draft.file) form.set("file", draft.file);
        try {
          const { review } = await api<{ review: Review }>("/reviews", { method: "POST", form });
          setReviews((rs) => [review, ...rs]);
          return review.id;
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) router.replace("/sign-in");
          throw e;
        }
      },
      details,
      loadReview,
      cancelReview: (id) =>
        act(async () => {
          await api(`/reviews/${id}`, { method: "DELETE" });
          setReviews((rs) => rs.filter((r) => r.id !== id));
          setDetails((d) => ({ ...d, [id]: null }));
        }),
      updateFinding: (reviewId, findingId, patch) =>
        act(async () => {
          const { finding } = await api<{ finding: Finding }>(`/reviews/${reviewId}/findings/${findingId}`, {
            method: "PATCH",
            json: patch,
          });
          setDetails((d) => {
            const r = d[reviewId];
            return r ? { ...d, [reviewId]: { ...r, findings: r.findings.map((f) => (f.id === findingId ? finding : f)) } } : d;
          });
          // The server also moved the reviewer, the last change and the decided count. Pick those up.
          await loadReview(reviewId);
        }),
      includeRemaining: (id) => reviewAction(id, "/include-remaining", "POST"),
      retryReview: (id) => reviewAction(id, "/retry", "POST"),
      archiveReview: (id) => reviewAction(id, "/archive", "POST"),
      reopenReview: (id) => reviewAction(id, "/reopen", "POST"),
      // Each export is recorded on the server, so reload the review to pick up its history.
      exportCommentSheet: (r, format = "xlsx") =>
        act(async () => {
          await download(`/reviews/${r.id}/comment-sheet.${format}`, `Comment sheet, ${docName(r.document)}.${format}`);
          await loadReview(r.id);
        }),
      downloadReport: (r) =>
        act(async () => {
          await download(`/reviews/${r.id}/report.pdf`, `Subvera report, ${docName(r.document)}.pdf`);
          await loadReview(r.id);
        }),

      signOut: () => {
        clearToken();
        router.replace("/sign-in");
      },
      toast,
    };
  }, [session, projectId, loadedProject, people, reviews, details, draft, draftVersion, updateDraft, freshDraft, refresh, fail, storeReview, loadReview, router, toast]);

  return (
    <>
      {ready ? <AppCtx.Provider value={value}>{children}</AppCtx.Provider> : <Gate session={session} failure={failure} />}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 print:hidden">
        {toastMsg && (
          <div className="flex max-w-[520px] items-center gap-2 rounded-pill bg-navy px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_12px_32px_-12px_rgba(14,42,71,.6)]">
            {toastMsg.tone === "error" ? (
              <CircleAlert size={15} className="shrink-0 text-[#FCA5A5]" aria-hidden />
            ) : (
              <CircleCheck size={15} className="shrink-0 text-teal" aria-hidden />
            )}
            {toastMsg.text}
          </div>
        )}
      </div>
    </>
  );
}

/** What shows before the workspace is ready: loading, a load failure, or no project to work in. */
function Gate({ session, failure }: { session: Session | null; failure: string | null }) {
  const router = useRouter();
  const signOut = () => {
    clearToken();
    router.replace("/sign-in");
  };
  const noProjects = session && session.projects.length === 0;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-canvas px-4 text-center">
      <Logo width={118} href={null} />
      {failure || noProjects ? (
        <div className="max-w-[420px]">
          <p className="text-[15px] font-medium">{failure ? "Subvera couldn’t load your workspace" : "You’re not on a project yet"}</p>
          <p className="mt-1.5 text-[14px] text-fg-muted">{failure ?? "Ask your company administrator to add you to a project."}</p>
          <div className="mt-5 flex justify-center gap-2">
            {failure && (
              <button type="button" onClick={() => window.location.reload()} className={appButton("primary", "h-9 px-3.5")}>
                Try again
              </button>
            )}
            <button type="button" onClick={signOut} className={appButton("outline", "h-9 px-3.5")}>
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-[14px] text-fg-muted">
          <LoaderCircle size={16} className="animate-spin text-teal-dark motion-reduce:animate-none" aria-hidden />
          Loading your workspace
        </p>
      )}
    </main>
  );
}

function savedProject() {
  try {
    return Number(localStorage.getItem(PROJECT_KEY)) || null;
  } catch {
    return null;
  }
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

/**
 * One review in full, loaded on first use and polled every few seconds while it runs. `review` is
 * undefined while loading and null when it doesn't exist (or isn't in the user's organisation).
 */
export function useReview(id: number) {
  const { details, loadReview, toast } = useApp();
  const review = details[id];
  const status = review?.status;

  useEffect(() => {
    loadReview(id);
  }, [id, loadReview]);

  useEffect(() => {
    if (status !== "Running") return;
    const t = setInterval(() => loadReview(id), 3000);
    return () => clearInterval(t);
  }, [id, status, loadReview]);

  // Say so when the result arrives while the engineer is watching.
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current === "Running" && status === "Complete") toast("Review complete");
    if (previous.current === "Running" && status === "Failed") toast("The review couldn’t be completed", "error");
    previous.current = status;
  }, [status, toast]);

  return review;
}

export function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
