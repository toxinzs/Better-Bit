// Things you can own once money stops being the problem (v2.16). Prices are flat dollars, not scaled by
// country: a yacht costs a yacht everywhere. `status` is what owning it does for how the world sees you,
// `appr` is the yearly drift in what it's worth (negative = it loses value), `upkeep` is the yearly bill.

export type LuxuryDef = {
  key: string;
  label: string;
  icon: string; // Ionicons name
  blurb: string;
  price: number;
  upkeep: number;
  status: number;
  appr: number;
  minAge?: number;
};

export const LUXURIES: LuxuryDef[] = [
  { key: "watches", label: "Watch collection", icon: "watch", blurb: "Small, quiet and worth more than most cars.", price: 60000, upkeep: 1000, status: 3, appr: 0.04 },
  { key: "supercar", label: "Supercar", icon: "car-sport", blurb: "Loud, low and gone in a blur. It loses value the day you drive it.", price: 220000, upkeep: 12000, status: 6, appr: -0.08 },
  { key: "art", label: "Art collection", icon: "color-palette", blurb: "Walls that appreciate. Some of it might even be good.", price: 250000, upkeep: 4000, status: 6, appr: 0.06 },
  { key: "penthouse", label: "Skyline penthouse", icon: "business", blurb: "The whole top floor, with a view of everyone else's.", price: 3500000, upkeep: 90000, status: 12, appr: 0.045 },
  { key: "yacht", label: "Yacht", icon: "boat", blurb: "Eighty feet of reasons to take a day off. Crew not included in the price.", price: 1800000, upkeep: 180000, status: 14, appr: -0.04 },
  { key: "vineyard", label: "Vineyard", icon: "wine", blurb: "Hills, barrels and a label with your name on it.", price: 2400000, upkeep: 60000, status: 10, appr: 0.03 },
  { key: "jet", label: "Private jet", icon: "airplane", blurb: "Never queue again. Never explain the fuel bill either.", price: 8000000, upkeep: 900000, status: 18, appr: -0.05 },
  { key: "team", label: "Stake in a sports team", icon: "trophy", blurb: "A seat in the owners' box and a say in the trade deadline.", price: 25000000, upkeep: 250000, status: 22, appr: 0.07 },
  { key: "island", label: "Private island", icon: "sunny", blurb: "Sand, palms and nobody who can reach you.", price: 30000000, upkeep: 1200000, status: 26, appr: 0.03 },
];

export const luxDef = (k?: string) => LUXURIES.find((l) => l.key === k);
