/**
 * "Tap the place on the diagram" questions — pure, no IO.
 *
 * Where a sound comes from (its makhraj) is a place, so the answer is picked
 * on a drawing of the mouth and throat rather than from a list of names. It
 * is an ordinary `mcq` underneath: one option per REGION of the drawing,
 * labelled `diagram:<region>`, the right one flagged correct. The drawing
 * (components/app/mouth-diagram.tsx) knows the regions by these ids.
 */

export const REGIONS = {
  nose: "The nose (al-khayshūm)",
  lips: "The lips (ash-shafatān)",
  throat_deep: "The deepest part of the throat",
  throat_middle: "The middle of the throat",
  throat_top: "The top of the throat, nearest the mouth",
  tongue_tip: "The tip of the tongue",
  tongue_middle: "The middle of the tongue",
  tongue_back: "The back of the tongue",
  tongue_sides: "The sides of the tongue",
  mouth_hollow: "The empty space of the mouth and throat (al-jawf)",
} as const;

export type Region = keyof typeof REGIONS;

/**
 * The five main groups of articulation points, for a question about the
 * groups themselves. Same drawing, closer in, with the tongue and the throat
 * each one place. Labelled `diagram:group_<id>`; a question offers either
 * these or the places above, never both.
 */
export const GROUPS = {
  mouth_hollow: "The oral cavity (al-jawf)",
  throat: "The throat (al-ḥalq)",
  tongue: "The tongue (al-lisān)",
  lips: "The lips (ash-shafatān)",
  nose: "The nasal cavity (al-khayshūm)",
} as const;

export type Group = keyof typeof GROUPS;

const LABEL = /^diagram:([a-z_]+)$/;
const GROUP_LABEL = /^diagram:group_([a-z_]+)$/;

export function groupOf(label: string): Group | null {
  const m = GROUP_LABEL.exec(label.trim());
  return m && m[1] in GROUPS ? (m[1] as Group) : null;
}

/** True when these options are the five groups. */
export function isGroupDiagram(options: { label: string }[] | null | undefined): boolean {
  return !!options && options.length >= 2 && options.every((o) => groupOf(o.label) !== null);
}

export function regionOf(label: string): Region | null {
  const m = LABEL.exec(label.trim());
  return m && m[1] in REGIONS ? (m[1] as Region) : null;
}

/** True when these options are places on the diagram rather than answers. */
export function isDiagram(options: { label: string }[] | null | undefined): boolean {
  return isGroupDiagram(options)
    || (!!options && options.length >= 2 && options.every((o) => regionOf(o.label) !== null));
}
