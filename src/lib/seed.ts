// The Patels: a sample family so judges and new parents can try everything at once.
// Every "recording" here is a labelled placeholder. No one's signing is faked:
// real recordings come from real Deaf signers, added by the family.
import type { Card, Family } from "./types";
import { today } from "./store";

export const TINTS = ["#f4d9c6", "#d9e6dc", "#e3dcef", "#f2e6c2", "#dbe3ee", "#efd6d2"];

function daysAgo(n: number, now: Date): string {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return today(d);
}

export function samplePatels(now = new Date()): { family: Family; cards: Card[] } {
  const t = now.getTime();
  const aanya = { name: "Aanya", age: 7, deaf: true };
  const family: Family = {
    surname: "Patel",
    signer: aanya,
    members: [
      { name: "Priya", relation: "Mum" },
      { name: "Rohan", relation: "Dad" },
      { name: "Nani", relation: "Grandmother" },
      { name: "Oreo", relation: "Dog" },
    ],
    sample: true,
    createdAt: t,
  };

  let n = 0;
  const card = (c: Omit<Card, "id" | "createdAt" | "practice"> & { practised?: number }): Card => {
    const { practised = 0, ...rest } = c;
    n += 1;
    return {
      ...rest,
      id: `sample_${n}`,
      createdAt: t - n * 60_000,
      practice: { count: practised, matched: Math.max(0, practised - 1), lastAt: practised ? t - 86_400_000 : undefined },
    };
  };

  const cards: Card[] = [
    card({ word: "Oreo", note: "our dog", kind: "name", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[0], day: daysAgo(6, now), featured: true, practised: 5 }),
    card({ word: "Nani", note: "Mum's mum, visits on Sundays", kind: "name", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[2], day: daysAgo(6, now), practised: 4, alsoReads: ["grandmother"] }),
    card({ word: "Aanya", note: "her own name sign, from her Deaf school", kind: "name", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[5], day: daysAgo(9, now), practised: 7 }),
    card({ word: "Mum", note: "how Aanya signs Priya", kind: "name", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[3], day: daysAgo(9, now), practised: 6 }),
    card({ word: "Dad", note: "how Aanya signs Rohan", kind: "name", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[4], day: daysAgo(9, now), practised: 6 }),
    card({ word: "bath time", kind: "everyday", source: "avatar", tint: TINTS[1], day: today(now), practised: 3, tip: "Rub both fists up and down on your chest.", alsoReads: ["bath", "wash"] }),
    card({ word: "milk", kind: "everyday", source: "avatar", tint: TINTS[3], day: today(now), practised: 1, tip: "Squeeze one hand open and shut, like milking a cow." }),
    card({ word: "too loud?", note: "what she asks when the TV is up", kind: "family", source: "recording", signedBy: aanya, placeholder: true, tint: TINTS[4], day: today(now), alsoReads: ["loud", "noisy"] }),
    card({ word: "swimming", kind: "everyday", source: "avatar", tint: TINTS[3], day: daysAgo(2, now), practised: 2 }),
    card({ word: "more", kind: "everyday", source: "avatar", tint: TINTS[0], day: daysAgo(3, now), practised: 4, tip: "Bring the fingertips of both hands together, twice." }),
    card({ word: "sleep", kind: "everyday", source: "avatar", tint: TINTS[2], day: daysAgo(1, now), practised: 2 }),
    card({ word: "all done", kind: "everyday", source: "avatar", tint: TINTS[1], day: daysAgo(4, now), practised: 3, alsoReads: ["finished"] }),
  ];
  return { family, cards };
}
