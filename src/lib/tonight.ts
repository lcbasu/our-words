import type { Card } from "./types";

/** Iris can check standard signs. A family's name signs belong to the family, so Iris never grades them. */
export function irisCanCheck(card: Card): boolean {
  return card.kind !== "name";
}

/**
 * "Tonight: 3 words from Aanya's day". Words from today come first, then the
 * ones practised least, then the oldest practice. Name signs are left out:
 * they are practised by watching and copying the person who signs them.
 */
export function tonightsWords(cards: Card[], day: string, count = 3): Card[] {
  return cards
    .filter(irisCanCheck)
    .slice()
    .sort((a, b) => {
      const ta = a.day === day ? 0 : 1;
      const tb = b.day === day ? 0 : 1;
      if (ta !== tb) return ta - tb;
      if (a.practice.count !== b.practice.count) return a.practice.count - b.practice.count;
      return (a.practice.lastAt ?? 0) - (b.practice.lastAt ?? 0);
    })
    .slice(0, count);
}

export function practisedLabel(card: Card): string {
  const n = card.practice.count;
  if (n === 0) return "not practised yet";
  if (n === 1) return "you've practised it once";
  if (n === 2) return "you've practised it twice";
  return `you've practised it ${n} times`;
}

export function bylineFor(card: Card): string {
  const kind = card.kind === "name" ? "name sign" : card.kind === "family" ? "family sign" : "everyday word";
  if (card.source === "avatar") return `${kind} · Sign-Speak avatar`;
  const who = card.signedBy ? `${card.signedBy.name}${card.signedBy.age ? `, ${card.signedBy.age}` : ""}` : "family";
  return `${kind} · recorded by ${who}`;
}
