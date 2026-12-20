// Types and pure helpers for the app, plus the illustrative sample content used by the marketing demo.
// App data itself comes from the Subvera backend through lib/api.ts.

/* ---------- Marketing demo content (landing page and scripted demo only) ---------- */

export const SAMPLE_DOCUMENT = "Cross-Section Design Report Rev B.pdf";
export const SAMPLE_PROJECT = "Sample Project A";

/*
 * A review has three possible results per requirement. There is no severity and no status:
 * the engineer exports the findings to the project's comment sheet and tracks them there.
 */
export const nonCompliant = [
  {
    title: "Tensile utilisation above the acceptance limit",
    detail: "The installation load case reports a utilisation of 0.82. The acceptance limit quoted in the design criteria is 0.75.",
    standard: "API 17E",
    section: "6.3",
    clause: "6.3.2",
    location: "Section 6.3, p. 28",
  },
  {
    title: "Design life is inconsistent",
    detail: "Section 2 states a design life of 20 years. Section 7 uses 25 years in the fatigue assessment.",
    standard: "API 17E",
    section: "5.1",
    clause: "5.1.4",
    location: "Sections 2 and 7",
  },
  {
    title: "Minimum bend radius differs between sections",
    detail: "The storage and installation bend radii differ. No justification is given for the lower value.",
    standard: "API 17L1",
    section: "5.2",
    clause: "5.2.1",
    location: "Section 5.1, p. 19",
  },
];

export const missingInfo = [
  {
    title: "Hydrostatic test hold duration",
    detail: "A test pressure is given for the steel tubes, but no hold time is stated.",
    standard: "API 17E",
    section: "9.2",
    clause: "9.2.3",
    expected: "Testing requirements, Section 9",
  },
  {
    title: "Fatigue safety factor",
    detail: "The fatigue results are reported without the design fatigue factor used.",
    standard: "API 17E",
    section: "7.4",
    clause: "7.4.1",
    expected: "Fatigue assessment, Section 7",
  },
  {
    title: "Hang-off load case definition",
    detail: "The termination scope is selected, but no hang-off load case is defined.",
    standard: "API 17L1",
    section: "6.1",
    clause: "6.1.5",
    expected: "Load cases, Section 6",
  },
  {
    title: "Armour wire material traceability",
    detail: "No reference to material certification or traceability for the armour wires.",
    standard: "API 17E",
    section: "4.3",
    clause: "4.3.6",
    expected: "Materials, Section 4",
  },
];

export const compliantChecks = [
  { title: "Design pressure defined for each steel tube", standard: "API 17E", section: "5.2", clause: "5.2.1", location: "Section 3.2" },
  { title: "Operating temperature range stated", standard: "API 17E", section: "5.1", clause: "5.1.2", location: "Section 2.4" },
  { title: "Materials specified with grade", standard: "API 17E", section: "4.1", clause: "4.1.1", location: "Section 4.1" },
  { title: "Fluid compatibility statement included", standard: "API 17E", section: "4.5", clause: "4.5.2", location: "Section 4.5" },
  { title: "Document revision control present", standard: "API 17L1", section: "3.4", clause: "3.4.1", location: "Cover page" },
];

export const COMPLIANT_TOTAL = 38;

export const projectPhases = [
  { title: "Design phase", options: ["Umbilical design", "Component design", "Ancillaries design"] },
  { title: "Procurement phase", options: ["Component procurement", "Ancillaries procurement"] },
  {
    title: "Fabrication phase",
    options: [
      "Component fabrication",
      "Component fabrication - Corrosion protection (Steel tubes)",
      "Component fabrication - Welding (Steel tubes)",
      "Umbilical fabrication",
      "Ancillaries fabrication",
    ],
  },
  {
    title: "Qualification/Verification phase",
    options: ["Component qualification/verification", "Umbilical qualification/verification", "Ancillaries qualification"],
  },
  { title: "FAT and termination phase", options: ["Component FAT", "Umbilical FAT", "Umbilical termination", "Ancillaries FAT"] },
  { title: "Storage phase", options: ["Umbilical storage", "Umbilical storage (reel)", "Umbilical wet storage"] },
  {
    title: "Load-out and installation phase",
    options: ["Umbilical load-out", "Umbilical load-out (carousel)", "Umbilical load-out (reel)", "Installation"],
  },
];

/** Initials, for the marketing demo's avatars. App users are identified by `UserId`. */
export type MemberId = string;

/* ---------- Standards library ---------- */

/**
 * An approved check-list loaded on the backend (GET /api/standards): the industry standards, plus the
 * specifications of each client the company has the Project specifications add-on for.
 */
export type Standard = {
  id: number;
  standard: string;
  edition: string;
  /** "Industry" applies to every project; a client name only to that client's projects. */
  owner: string;
  items: number;
  /** Why the signed-in person can't tick it (no licence, expired, waiting, no seat), or null if they can. */
  lockedReason: string | null;
  /** The company-wide answer, ignoring seats: whether it can be a project default. */
  companyLockedReason: string | null;
};

/** The standards a project can check against: every industry standard plus its client's own specifications. */
export function standardsFor(standards: Standard[], client: string | null) {
  return standards.filter((s) => s.owner === "Industry" || s.owner === client);
}

/** "2 standards · 1 specification": what is ticked and usable (GSC Rev02, decision 7). */
export function standardsCount(standards: Standard[], ticked: string[]) {
  const usable = standards.filter((s) => ticked.includes(s.standard) && !s.lockedReason);
  const industry = usable.filter((s) => s.owner === "Industry").length;
  const specs = usable.length - industry;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return standards.some((s) => s.owner !== "Industry") ? `${plural(industry, "standard")} · ${plural(specs, "specification")}` : plural(industry, "standard");
}

/* ---------- Standard licences (GSC Rev02) ---------- */

export type LicenceStatus = "pending" | "active" | "expiring" | "expired" | "rejected";

export type Licence = {
  id: number;
  standard: string;
  edition: string;
  supplier: string;
  licenceType: "Single user" | "Multi-user" | "Enterprise";
  number: string;
  /** Null for Enterprise, which covers everyone. */
  seats: number | null;
  seatsUsed: number;
  /** "3 of 5 seats used" or "All users". */
  seatText: string;
  /** YYYY-MM-DD. */
  startsOn: string;
  expiresOn: string;
  daysLeft: number;
  status: LicenceStatus;
  /** Subvera's reason when it couldn't verify the licence. */
  reason: string | null;
  renewsId: number | null;
  renewal: boolean;
  /** Null when Subvera added the licence itself (no file was uploaded). */
  proofName: string | null;
  declaredBy: string;
  declaredAt: string;
  checkedAt: string | null;
};

export type LicenceDetail = Licence & {
  seatHolders: { id: UserId; name: string; initials: string; email: string }[];
  history: { action: string; by: string; when: string }[];
};

export type LicenceCounts = Record<LicenceStatus, number>;

export type LicenceOverview = {
  licences: Licence[];
  counts: LicenceCounts;
  /** Standards a licence can be for: the industry check-lists Subvera has loaded. */
  standards: { standard: string; edition: string }[];
  suppliers: string[];
  licenceTypes: Licence["licenceType"][];
  people: { id: UserId; name: string; initials: string; email: string; invited: boolean }[];
};

/** A licence as Subvera's verification page lists it. */
export type SubmittedLicence = Licence & { company: { id: number; name: string }; submittedBy: string; submittedAt: string };

/** "31 Jan 2027" from a YYYY-MM-DD date, without time zone shifts. */
export function longDate(ymd: string | null | undefined) {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/* ---------- Project specifications add-on ---------- */

export type AddonRequest = {
  id: number;
  kind: "access" | "specification";
  client: string | null;
  note: string | null;
  organisation: { id: number; name: string };
  requestedBy: { id: UserId; name: string; email: string };
  requestedAt: string;
  doneAt: string | null;
};

/** GET /api/addons: the clients the company has the add-on for, and its open requests. */
export type AddonState = { clients: string[]; accessRequest: AddonRequest | null; specificationRequests: AddonRequest[] };

/* ---------- Review wizard (controlled metadata from GET /api/metadata/...) ---------- */

export type DocumentCategory = { tag: string; label: string; types: { tag: string; label: string }[] };

export type MetadataOption = {
  label: string;
  tag: string;
  /** Set on a variant of another option in a "Choose one." group, e.g. Steel Tubes (Coated) -> TUBE. */
  variantOf?: string;
};

export type MetadataGroup = {
  key: string;
  label: string;
  /** At least one must be ticked. False when nothing can be picked, or when some values are always checked. */
  required: boolean;
  /** A Component document covers one component: radio buttons, "Choose one." (GSC Rev03). */
  single: boolean;
  options: MetadataOption[];
  /** Tags the server adds itself: ALL_* and anything not highlighted in the workbook. Never shown as options. */
  automatic: string[];
  /** Labels of the automatic values that name something specific ("Umbilical Load-out"), for the info line. */
  alwaysChecked: string[];
};

export type DocumentTypeInfo = {
  tag: string;
  label: string;
  category: { tag: string; label: string };
  groups: MetadataGroup[];
  canStart: boolean;
  blockedReason: string | null;
};

/*
 * The wizard only shows a scope step when the document type has something for the user to pick there.
 * Everything else is added by the server, so a type with no options goes straight to standards and upload.
 */
/* In the order of the GSC Rev03 screens: project phase comes after the analyses and the equipment. */
export const SCOPE_STEPS: { key: string; title: string; groups: string[] }[] = [
  { key: "umbilical", title: "Umbilical scope", groups: ["umbilical_type", "umbilical_construction", "umbilical_components"] },
  { key: "analysis", title: "Analysis scope", groups: ["analysis_scope"] },
  { key: "ancillary", title: "Termination and ancillary scope", groups: ["ancillary_scope"] },
  { key: "phase", title: "Project phase", groups: ["project_phase"] },
  { key: "installation", title: "Installation scope", groups: ["installation_scope"] },
];

export type ScopeStep = { key: string; title: string; groups: MetadataGroup[] };

/**
 * The scope steps this document type needs, each with only the groups that have options. A Component
 * document's first step is "Component scope": it picks one component.
 */
export function scopeStepsFor(info: DocumentTypeInfo | null): ScopeStep[] {
  if (!info) return [];
  return SCOPE_STEPS.map((s) => {
    const groups = info.groups.filter((g) => s.groups.includes(g.key) && g.options.length > 0);
    const title = s.key === "umbilical" && groups.some((g) => g.single) ? "Component scope" : s.title;
    return { key: s.key, title, groups };
  }).filter((s) => s.groups.length > 0);
}

/** Step titles in order: Document, the scope steps this type needs, then Standards and upload and Review. */
export function wizardSteps(info: DocumentTypeInfo | null) {
  return ["Document", ...scopeStepsFor(info).map((s) => s.title), "Standards and upload", "Review"];
}

/** The stages the backend reports in `stage` while a review runs, in order. */
export function progressSteps(standards: string[]) {
  return ["Reading and structuring the document", `Checking against ${standards.join(", ")}`, "Compiling findings"];
}

/* ---------- People and projects ---------- */

export type UserId = number;

export type Person = {
  id: UserId;
  name: string;
  email: string;
  initials: string;
  jobTitle: string;
  /** "admin" can manage projects and members; everyone else is "engineer". */
  role: "admin" | "engineer";
  /** Subvera staff who manage the tagging and check-lists every organisation shares. */
  superadmin: boolean;
  /** Whether sign-in asks for a code from an authenticator app. Only sent for the signed-in user. */
  otpEnabled?: boolean;
};

/* ---------- Tagging releases (super admin) ---------- */

export type TaggingFile = {
  id: number;
  name: string;
  /** The master workbook holds the full lists; workflow workbooks hold one document type per sheet. */
  kind: "master" | "workflow";
  sheets: string[];
  sha256: string;
  sizeBytes: number;
};

/** One complete set of tagging. Uploads make a draft; publishing makes it live; the old one is kept for rollback. */
export type TaggingRelease = {
  id: number;
  status: "draft" | "active" | "superseded";
  baseReleaseId: number | null;
  createdAt: string;
  createdBy: { id: UserId; name: string } | null;
  publishedAt: string | null;
  publishedBy: { id: UserId; name: string } | null;
  files: TaggingFile[];
  hasMaster: boolean;
  counts: { documentTypes: number; values: number };
  /** What changed against the release it was based on, and what to know before publishing. */
  summary: {
    added?: { tag: string; label: string }[];
    removed?: { tag: string; label: string; reason: string | null }[];
    changed?: { tag: string; label: string; changes: string[] }[];
    master?: "added" | "changed";
    warnings?: string[];
    note?: string;
  };
};

export type TaggingOverview = { active: TaggingRelease | null; drafts: TaggingRelease[]; history: TaggingRelease[] };

export const SEATS = 5;

/** Sidebar counts from GET /api/auth/me. Only the ones that apply to the person are present. */
export type Badges = { licencesExpiring?: number; licencesExpired?: number; licencesToCheck?: number };

/** A company member as the Members page lists them (GET /api/members). */
export type Member = Person & {
  /** "invited" until they accept; "expired" when the invite link ran out first. */
  state: "active" | "invited" | "expired";
  invitedAt: string | null;
  inviteExpiresAt: string | null;
  projects: number[];
};

export type Project = {
  id: number;
  name: string;
  /** The client's own project number. Optional. */
  number: string | null;
  /** The project's client (TotalEnergies, BP...), whose specifications apply. Needs the add-on for that client. */
  operator: string | null;
  /** Pre-selected when someone starts a review on this project. */
  standards: string[];
  members: UserId[];
  /** People who have left the project. Their names stay on the reviews they did. */
  former: UserId[];
};

/* ---------- Reviews ---------- */

export type FindingKind = "non-compliant" | "missing" | "compliant";

export type Finding = {
  id: number;
  kind: FindingKind;
  title: string;
  detail: string;
  standard: string;
  section: string;
  clause: string;
  location: string;
  /** What the document states ("Not stated" for missing). Empty on findings made before these fields. */
  documentSays: string;
  /** The clause's requirement in one plain sentence. */
  standardRequires: string;
  /** What the engineer should confirm. */
  check: string;
  /** The engineer's note, for the review record. It isn't added to the comment sheet. */
  comment: string | null;
  /** Non-compliant and missing findings only: whether it goes into the comment sheet. Null until decided. */
  commentSheet: CommentSheetChoice | null;
};

export type CommentSheetChoice = "include" | "exclude";

/** Non-compliant and missing findings still waiting for an include or exclude decision. */
export const undecided = (findings: Finding[]) => findings.filter((f) => f.kind !== "compliant" && !f.commentSheet);

/** The comment sheet rows in the exported order: non-compliant first, then missing information. */
export const inCommentSheet = (findings: Finding[]) =>
  findings
    .filter((f) => f.kind !== "compliant" && f.commentSheet !== "exclude")
    .sort((a, b) => Number(a.kind !== "non-compliant") - Number(b.kind !== "non-compliant"));

export type ActivityKind =
  | "Review started"
  | "Findings reviewed"
  | "Comment sheet exported"
  | "PDF report downloaded"
  | "Archived"
  | "Reopened"
  | "Reviewer changed";

/** `when` is an ISO timestamp. */
export type Activity = { kind: ActivityKind; when: string; by: UserId | null };

/*
 * Running while the backend checks it, Complete once results are in, Archived once the engineer has finished
 * with it, Failed when the check couldn't produce a trustworthy result (no findings are shown then).
 */
export type ReviewStatus = "Running" | "Complete" | "Archived" | "Failed";

/** A review as the list endpoint returns it. Dates are ISO timestamps. */
export type Review = {
  id: number;
  projectId: number;
  /** The uploaded file name. */
  document: string;
  /** The file name without the extension and revision, e.g. "Calculation - Steel Tube WT". */
  title: string;
  /** The revision read from the end of the file name ("2", "W5", "B"), or "" when it has none. */
  revision: string;
  docType: string;
  standards: string[];
  /** Pages with no readable text (scanned images). They weren't checked. */
  unreadablePages: number[];
  status: ReviewStatus;
  /** What the job is doing while Running. */
  stage: string | null;
  /** Why it failed, when Failed. */
  error: string | null;
  /** Who has the review now: whoever started it, then whoever last made a decision or note. Set by the server. */
  reviewedBy: UserId;
  createdAt: string;
  completedAt: string | null;
  /** The last change: started, check finished, a decision or note, archived or reopened. */
  updatedAt: string;
  archivedAt: string | null;
  /** Who archived it. Null while it isn't archived. */
  archivedBy: UserId | null;
  /** The PDF, extracted text and findings were deleted after the 30-day retention period. */
  contentDeleted: boolean;
  counts: Record<FindingKind, number>;
  /** Whether the comment sheet has been exported since the review was last reopened. */
  exported: boolean;
  /** Non-compliant and missing findings with a comment sheet decision. */
  decided: number;
  /** A failed review that still has its file, so the check can run again without a new upload. */
  canRetry: boolean;
};

/** A single review with its findings and history (GET /api/reviews/<id>). */
export type ReviewDetail = Review & { findings: Finding[]; activity: Activity[] };

/** True when two file names are the same revision of the same document. */
export const sameRevision = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14 Oct 2026" from an ISO timestamp, in the viewer's time zone. */
/** [3, 7, 12, 13, 14, 15] -> "3, 7 and 12–15". */
function pageList(pages: number[]) {
  const runs: [number, number][] = [];
  for (const p of [...pages].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && p === last[1] + 1) last[1] = p;
    else runs.push([p, p]);
  }
  const parts = runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The warning for pages Subvera couldn't read. Worded the same as the PDF report (exports.unreadable_note). */
export function unreadableNote(pages: number[]) {
  if (pages.length === 1) return `Subvera couldn’t read the text on page ${pages[0]}, so it wasn’t checked. Check it yourself before relying on a missing information finding.`;
  return `Subvera couldn’t read the text on pages ${pageList(pages)}, so they weren’t checked. Check them yourself before relying on a missing information finding.`;
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
