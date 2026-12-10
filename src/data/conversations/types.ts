import type { Tag } from "../../engine/situation";
import type { Style } from "../../engine/styles";
import type { Value, Temper } from "../../engine/persona";

export type ConvCategory =
  | "parent" | "sibling" | "friend" | "partner" | "child" | "grandchild" | "coworker" | "classmate" | "ex";

// One choice's effects are small deltas; the engine scales `lvl` by the
// per-year diminishing-returns curve. Tokens in text: {n} first name,
// {he}/{He}/{him}/{his}/{His} from the person's gender.
export type SceneChoice = {
  label: string;
  result: string;
  lvl?: number; // change in relationship level
  hap?: number; // player happiness
  smarts?: number;
  looks?: number;
  health?: number;
  money?: number; // + gained / - spent
  favor?: number; // hidden favor with them
  tone?: "good" | "danger";
  style?: Style; // how you answer: the person's persona decides how it lands (engine/styles.ts)
  moment?: string; // worth remembering: written into your history with them
};

export type Scene = {
  id: string;
  who: ConvCategory[];
  age?: [number, number]; // the player's age
  theirAge?: [number, number]; // the other person's age
  text: string;
  choices: SceneChoice[];
  // tailoring: a scene with these only comes up when they're true of THIS person right now
  need?: Tag[]; // every one must hold (engine/situation.ts)
  value?: Value[]; // they care about at least one of these
  temper?: Temper[]; // they're one of these
  mem?: string[]; // they're holding one of these memories of you
};
