import { describe, expect, it } from "vitest";
import { acceptedForms, contentWords, editDistance, feedbackLine, matchSign, normalize, stem } from "../../src/lib/match";

describe("normalize", () => {
  it("lowercases, strips punctuation, quotes and accents", () => {
    expect(normalize("  Too LOUD?! ")).toBe("too loud");
    expect(normalize("“Oreo”'s")).toBe("oreo s");
    expect(normalize("Café")).toBe("cafe");
    expect(normalize("all-done.")).toBe("all done");
  });
});

describe("stem and distance", () => {
  it("stems a few common endings only", () => {
    expect(stem("bathing")).toBe("bath");
    expect(stem("dogs")).toBe("dog");
    expect(stem("glass")).toBe("glass");
    expect(stem("puppies")).toBe("puppy");
  });
  it("computes edit distance with an early exit", () => {
    expect(editDistance("milk", "milk")).toBe(0);
    expect(editDistance("grandmother", "grandmothr")).toBe(1);
    expect(editDistance("a", "abcdef", 2)).toBe(3);
  });
  it("drops filler words", () => {
    expect(contentWords("I want the milk please")).toEqual(["milk"]);
  });
});

describe("matchSign", () => {
  it("matches the exact word", () => {
    expect(matchSign("milk", "Milk.").verdict).toBe("match");
  });
  it("matches inside a sentence Iris writes", () => {
    expect(matchSign("milk", "I want milk").verdict).toBe("match");
  });
  it("matches a multi-word target when its content words are read", () => {
    expect(matchSign("bath time", "bath").verdict).toBe("match");
    expect(matchSign("all done", "finished").verdict).toBe("match");
  });
  it("matches through a synonym and says which one", () => {
    const r = matchSign("Mum", "mother");
    expect(r.verdict).toBe("match");
    expect(r.via).toBe("mother");
  });
  it("matches family-supplied extra readings", () => {
    expect(matchSign("too loud?", "noisy", ["loud", "noisy"]).verdict).toBe("match");
  });
  it("matches inflected forms", () => {
    expect(matchSign("swimming", "swim").verdict).toBe("match");
    expect(matchSign("dog", "dogs").verdict).toBe("match");
  });
  it("is honest when Iris read a different sign", () => {
    const r = matchSign("milk", "more");
    expect(r.verdict).toBe("miss");
    expect(r.heard).toBe("more");
  });
  it("calls a partial multi-word reading close", () => {
    expect(matchSign("brush teeth", "brush hair").verdict).toBe("close");
  });
  it("reports when nothing was read", () => {
    expect(matchSign("milk", "").verdict).toBe("nothing");
    expect(matchSign("milk", null).verdict).toBe("nothing");
  });
  it("does not let short words fuzzy-match", () => {
    expect(matchSign("cat", "car").verdict).toBe("miss");
  });
  it("keeps Nani and Nana (Hindi: grandfather) apart", () => {
    expect(acceptedForms("Nani")).toContain("grandmother");
    expect(matchSign("Nani", "nana").verdict).toBe("miss");
  });
});

describe("feedbackLine", () => {
  it("reads like the brief: what Iris read, then the verdict", () => {
    expect(feedbackLine("milk", matchSign("milk", "milk")).headline).toBe("Iris read: milk. That's it.");
    expect(feedbackLine("milk", matchSign("milk", "more")).headline).toBe("Iris read: more. Not quite.");
    expect(feedbackLine("milk", matchSign("milk", "")).headline).toBe("Iris couldn't read a sign that time.");
  });
});
