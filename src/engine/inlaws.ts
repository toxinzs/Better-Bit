import type { Character, Relationship } from "../types";
import { clamp } from "./util";
import { personaOf } from "./persona";
import { randomFirstName, randomLastName } from "../data/names";
import { arcOutcome } from "./arcs";

// Their family. Not people on your list (yet): a mother, a father and what the two of them make of you,
// kept on the partner. It colours the wedding, the holidays and the years after.

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export type InLaws = NonNullable<Relationship["inlaws"]>;

export function inlawsOf(c: Character, r: Relationship): InLaws {
  if (r.inlaws) return r.inlaws;
  const last = r.name.split(" ").slice(-1)[0] || randomLastName(c.originRegion);
  const pe = personaOf(r);
  // the family a partner comes from shows in who they are: a family-first partner has a family that is first
  const base = (hash(r.id + "inlaws") % 5) - 2 + (pe.values.includes("family") ? 0 : 0);
  const met = arcOutcome(c, "meetThem");
  const fromMeeting = met === "welcomed" ? 1 : met === "stiff" ? -1 : met === "dodged" ? -2 : 0;
  r.inlaws = {
    mother: `${randomFirstName("female", c.originRegion)} ${last}`,
    father: `${randomFirstName("male", c.originRegion)} ${last}`,
    regard: clamp(base + fromMeeting, -3, 3),
  };
  return r.inlaws;
}

export const regardWord = (n: number): string => (n >= 2 ? "adore you" : n >= 1 ? "like you" : n >= 0 ? "are still making up their minds" : n >= -1 ? "aren't convinced" : "don't think you're good enough");

export function moveRegard(c: Character, r: Relationship, d: number): void {
  const l = inlawsOf(c, r);
  l.regard = clamp(l.regard + d, -3, 3);
}

export const firstName = (full: string) => full.split(" ")[0];
