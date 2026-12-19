import { describe, expect, it } from "vitest";
import { samplePatels } from "../../src/lib/seed";
import { bylineFor, irisCanCheck, practisedLabel, tonightsWords } from "../../src/lib/tonight";
import { CardRuleError, today, validateCard } from "../../src/lib/store";
import type { Card } from "../../src/lib/types";

const now = new Date("2026-12-19T19:00:00");
const { family, cards } = samplePatels(now);

describe("the hard rule: no invented name signs", () => {
  it("refuses a name sign that uses the avatar", () => {
    const c: Card = { ...cards[0], source: "avatar", placeholder: false };
    expect(() => validateCard(c)).toThrow(CardRuleError);
    expect(() => validateCard(c)).toThrow(/never makes one up/);
  });
  it("refuses a family sign without a recording", () => {
    const c: Card = { ...cards[7], source: "avatar" };
    expect(() => validateCard(c)).toThrow(CardRuleError);
  });
  it("needs a signer and a recording for recorded cards", () => {
    expect(() => validateCard({ ...cards[1], signedBy: undefined })).toThrow(/who signed/);
    expect(() => validateCard({ ...cards[1], placeholder: false, recordingId: undefined })).toThrow(/Record the sign/);
  });
  it("accepts every seeded card", () => {
    for (const c of cards) expect(() => validateCard(c)).not.toThrow();
  });
  it("seeds no name sign from the avatar, and labels every seeded recording a placeholder", () => {
    for (const c of cards.filter((c) => c.kind === "name")) {
      expect(c.source).toBe("recording");
      expect(c.placeholder).toBe(true);
    }
  });
});

describe("sample family", () => {
  it("is the Patels, with Aanya (7, Deaf) as the signer", () => {
    expect(family.surname).toBe("Patel");
    expect(family.signer).toMatchObject({ name: "Aanya", age: 7, deaf: true });
    expect(family.members.map((m) => m.name)).toEqual(["Priya", "Rohan", "Nani", "Oreo"]);
  });
  it("features Oreo as the taped card", () => {
    expect(cards.filter((c) => c.featured).map((c) => c.word)).toEqual(["Oreo"]);
  });
});

describe("tonight's words", () => {
  it("picks three words from today first, never a name sign", () => {
    const picks = tonightsWords(cards, today(now));
    expect(picks).toHaveLength(3);
    expect(picks.every(irisCanCheck)).toBe(true);
    expect(picks.map((c) => c.word).sort()).toEqual(["bath time", "milk", "too loud?"]);
  });
  it("fills with the least-practised words when today is quiet", () => {
    const picks = tonightsWords(cards, "2000-01-01");
    expect(picks[0].practice.count).toBeLessThanOrEqual(picks[2].practice.count);
  });
});

describe("labels", () => {
  it("says who signed it, like the mock", () => {
    expect(bylineFor(cards[0])).toBe("name sign · recorded by Aanya, 7");
    expect(bylineFor(cards[5])).toBe("everyday word · Sign-Speak avatar");
  });
  it("counts practice in plain words", () => {
    expect(practisedLabel({ ...cards[5], practice: { count: 0, matched: 0 } })).toBe("not practised yet");
    expect(practisedLabel({ ...cards[5], practice: { count: 1, matched: 1 } })).toBe("you've practised it once");
    expect(practisedLabel(cards[5])).toBe("you've practised it 3 times");
  });
});
