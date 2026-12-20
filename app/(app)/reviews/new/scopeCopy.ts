/*
 * The words on the scope steps, as in the GSC Rev03 screens (one screenshot per document type, sent with the
 * revised metadata workflow sheets). The options themselves come from the server; this file only says how
 * to talk about them.
 */

import type { MetadataGroup, ScopeStep } from "@/lib/data";

/** What the screens call each document type in "Select the umbilical scope of the {noun}". */
const DOCUMENT_NOUNS: Record<string, string> = {
  CALC_T_WT: "calculation",
  DATA_UMB: "datasheet",
  DATA_COMP: "datasheet",
  DESIGN_RP_UMB: "design report",
  DESIGN_RP_UMB_AN: "analysis report",
  DESIGN_RP_ANCILL: "design report",
  "DWG_TERM-ANCILL": "drawing",
  DWG_REEL: "drawing",
  ITP_UMB: "inspection and test plan",
  ITP_COMP: "inspection and test plan",
  ITP_TUBE_WELD: "inspection and test plan",
  ITP_ANCILL: "inspection and test plan",
  MFG_UMB: "manufacturing specification",
  MFG_UMB_LENGTH: "length marking specification",
  MFG_COMP: "manufacturing specification",
  MFG_ANCILL: "manufacturing specification",
  PREMISE_UMB: "design premise",
  PREMISE_UMB_AN: "analysis premise",
  PREMISE_ANCILL: "design premise",
  PR_UMB_TEST: "test procedure",
  PR_COMP_TEST: "test procedure",
  PR_ANCILL_TEST: "test procedure",
  PR_T_WELD: "welding procedure",
  PR_UMB_SPH: "storage, preservation and handling procedure",
  PR_UMB_LO: "load-out procedure",
  PR_UMB_INST: "installation procedure",
  PR_ANCILL_INST: "installation procedure",
  PROC_SPEC_COMP: "procurement specification",
  PROC_SPEC_ANCILL: "procurement specification",
  PP_EXEC: "project execution plan",
  QP_PROJECT: "quality plan",
  QP_COMP: "quality plan",
  QP_ANCILL: "quality plan",
};

/** A type added to the workbooks later still reads well: "Umbilical Riser Report" -> "riser report". */
export function documentNoun(tag: string, label: string) {
  return DOCUMENT_NOUNS[tag] ?? label.replace(/^(Umbilical|Component|Ancillary)\s+/i, "").toLowerCase();
}

/** Each group's title, hint and what one of its options is called, for "Tick at least one component to continue". */
const GROUPS: Record<string, { title: string; one: string }> = {
  umbilical_type: { title: "Umbilical type", one: "umbilical type" },
  umbilical_construction: { title: "Umbilical construction", one: "construction" },
  umbilical_components: { title: "Umbilical components", one: "component" },
  project_phase: { title: "Project phases", one: "project phase" },
  analysis_scope: { title: "Analyses", one: "analysis" },
  ancillary_scope: { title: "Termination and ancillary equipment", one: "piece of equipment" },
  installation_scope: { title: "Installation activities", one: "installation activity" },
};

export function groupTitle(group: MetadataGroup) {
  if (group.single && group.key === "umbilical_components") return "Umbilical component";
  return GROUPS[group.key]?.title ?? group.label;
}

export function groupHint(group: MetadataGroup) {
  if (group.single) return "Choose one.";
  if (group.key === "umbilical_type" && group.required) return "Tick dynamic, static or both.";
  return group.required ? "Tick at least one." : "Optional. Tick any that apply.";
}

/** The footer line while a required group is empty. */
export function groupMissing(group: MetadataGroup) {
  if (group.single) return `Choose a ${GROUPS[group.key]?.one ?? "value"} to continue`;
  if (group.key === "umbilical_type") return "Tick dynamic, static or both to continue";
  return `Tick at least one ${GROUPS[group.key]?.one ?? "option"} to continue`;
}

/** "Select the umbilical scope of the design premise", then what Subvera checks. */
export function stepHeading(step: ScopeStep, noun: string): { title: string; sub: string } {
  const lead = "Subvera checks the requirements for";
  switch (step.key) {
    case "umbilical": {
      if (step.groups.some((g) => g.single)) {
        return { title: `Select the component scope of the ${noun}`, sub: `${lead} the component you select.` };
      }
      const parts = step.groups.map((g) => ({ umbilical_type: "type", umbilical_construction: "construction", umbilical_components: "components" })[g.key]!);
      const sub = parts.length === 1 && parts[0] === "components" ? `${lead} each component you select.` : `${lead} the umbilical ${joinWords(parts)} you select.`;
      return { title: `Select the umbilical scope of the ${noun}`, sub };
    }
    case "analysis":
      return { title: `Select the analysis scope of the ${noun}`, sub: `${lead} each analysis you select.` };
    case "ancillary":
      return { title: `Select the termination and ancillary scope of the ${noun}`, sub: `${lead} each piece of equipment you select.` };
    case "phase":
      return { title: `Select the project phases of the ${noun}`, sub: `${lead} each project phase you select.` };
    default:
      return { title: `Select the installation scope of the ${noun}`, sub: `${lead} each installation activity you select.` };
  }
}

/** The termination and ancillary equipment, in the five sets the screens show. Tags not listed go under "Other equipment". */
export const EQUIPMENT_SETS: { title: string; tags: string[] }[] = [
  { title: "Terminations and connections", tags: ["PIH", "THO", "STI", "J_BOX", "W_LINK"] },
  { title: "Bend protection", tags: ["BR", "BS", "DBSC", "BELL"] },
  { title: "Buoyancy and ballast", tags: ["BM", "BALLAST_MOD", "SB", "SB_CLAMP"] },
  { title: "Clamps, seals and supports", tags: ["CENTRAL", "IJ-TUBE_SEAL", "TB_CLAMP", "HB_CLAMP", "R_CLAMP", "TETHER", "PIG_SYSTEM", "GRIP"] },
  { title: "Protection and VIV suppression", tags: ["ABRASION", "CROSSING", "FIRE", "STRAKE"] },
];

/** Words the workbooks capitalise that stay capitalised in sentence case. */
const PROPER = new Set(["Chinese"]);

/**
 * The workbooks write labels in title case ("Pull-in Head", "Electrical Cables (LV)"); the screens use
 * sentence case and keep abbreviations ("Pull-in head", "Electrical cables (LV)", "Umbilical FAT", "I/J-tube seal").
 */
export function sentenceCase(label: string) {
  return label
    .split(" ")
    .map((word, i) =>
      word
        .split(/([-/(])/)
        .map((part, j) => {
          const bare = part.replace(/\)$/, "");
          if ((i === 0 && j === 0) || /^[A-Z0-9&]{2,}$/.test(bare) || /^[A-Z]$/.test(bare) || PROPER.has(bare)) return part;
          return part.toLowerCase();
        })
        .join(""),
    )
    .join(" ");
}

/** Mid-sentence: "Component FAT" -> "component FAT", but "FAT testing" stays as it is. */
function midSentence(label: string) {
  const text = sentenceCase(label);
  const first = text.split(/[\s/-]/)[0];
  return /^[A-Z0-9&]{2,}$/.test(first) || PROPER.has(first) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

function joinWords(words: string[]) {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** "Umbilical load-out is always checked, so it is not listed." */
export function alwaysCheckedLine(labels: string[]) {
  const words = labels.map((l, i) => (i === 0 ? sentenceCase(l) : midSentence(l)));
  return labels.length === 1 ? `${words[0]} is always checked, so it is not listed.` : `${joinWords(words)} are always checked, so they are not listed.`;
}

/** Steel tubes (Coated) as a variant of Steel tubes: "Steel tube type", "Uncoated", "Coated". */
export function variantCopy(base: string, variants: string[]) {
  const qualifiers = variants.map((v) => sentenceCase(v.match(/\(([^)]+)\)\s*$/)?.[1] ?? v));
  const plain = `Un${qualifiers[0]?.toLowerCase() ?? "qualified"}`;
  const title = `${sentenceCase(base).replace(/s$/, "")} type`;
  const hint = `Tick ${joinWords([plain.toLowerCase(), ...qualifiers.map((q) => q.toLowerCase())]).replace(/ and ([^,]+)$/, ", $1 or both")}.`;
  return { title, plain, qualifiers, hint };
}
