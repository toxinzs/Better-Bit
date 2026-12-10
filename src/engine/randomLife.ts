import { Appearance, Gender, RegionKey } from "../types";
import { REGIONS } from "../data/regions";
import { citiesFor } from "../data/cities";
import { randomFirstName, randomLastName } from "../data/names";
import { appearanceFromSeed } from "../data/appearance";
import { createCharacter } from "./lifeEngine";

import { random } from "./rng";
// Everything the start screen asks for, rolled in one go: who you are, where you're born,
// who your family is and what you look like.
export type LifeSpec = { gender: Gender; region: RegionKey; cityKey: string | undefined; firstName: string; lastName: string; seed: number; appearance: Appearance };

export function rollLifeSpec(): LifeSpec {
  const r = random();
  const gender: Gender = r < 0.49 ? "female" : r < 0.98 ? "male" : "nonbinary";
  const regions = Object.keys(REGIONS) as RegionKey[];
  const region = regions[Math.floor(random() * regions.length)];
  const cities = citiesFor(region);
  const cityKey = cities.length ? cities[Math.floor(random() * cities.length)].key : undefined;
  const seed = (random() * 999983) | 0;
  return {
    gender, region, cityKey,
    firstName: randomFirstName(gender, region),
    lastName: randomLastName(region),
    seed,
    appearance: appearanceFromSeed(seed, gender, region),
  };
}

export function lifeFromSpec(s: LifeSpec) {
  return createCharacter(s.firstName.trim() || "Alex", s.lastName.trim() || "Smith", s.gender, s.region, s.seed, { appearance: s.appearance, birthCity: s.cityKey });
}
