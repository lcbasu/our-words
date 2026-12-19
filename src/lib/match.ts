// Decides whether what Iris read counts as the word a parent was practising.
// Pure functions only, so they are easy to test and run the same everywhere.

export type Verdict = "match" | "close" | "miss" | "nothing";

export interface MatchResult {
  verdict: Verdict;
  /** What Iris read, cleaned up for display ("" when nothing was read). */
  heard: string;
  /** Set when the match came through a synonym, e.g. "mother" for "mum". */
  via?: string;
}

// Words that carry no meaning for a single-sign check. Iris returns English
// sentences, so "I want milk" should still count as "milk".
const FILLER = new Set([
  "a", "an", "the", "i", "me", "my", "you", "your", "we", "our", "it", "is", "are",
  "am", "be", "to", "of", "and", "please", "want", "wants", "time", "this", "that",
  "do", "does", "for", "on", "in", "at", "with", "now", "again", "yes",
]);

// Groups of English words that one ASL sign can be read as. Each group is
// symmetric: any member counts for any other. Kept short and conservative:
// a wrong synonym would tell a parent they got it right when they didn't.
const SYNONYM_GROUPS: string[][] = [
  ["mum", "mom", "mother", "mommy", "mummy", "mama"],
  ["dad", "father", "daddy", "papa"],
  ["grandma", "grandmother", "nani", "granny"],
  ["grandpa", "grandfather", "grandad"],
  ["dog", "puppy", "doggy"],
  ["cat", "kitty", "kitten"],
  ["bath", "bathe", "bathtub"],
  ["toilet", "bathroom", "restroom", "potty"],
  ["loud", "noisy", "noise"],
  ["sleep", "asleep"],
  ["bed", "bedtime"],
  ["eat", "food"],
  ["drink", "thirsty"],
  ["finish", "finished", "done", "all done"],
  ["hurt", "pain", "ouch"],
  ["love", "loves"],
  ["swim", "swimming"],
  ["play", "playing"],
  ["help", "helping"],
  ["school", "class"],
  ["hello", "hi", "hey"],
  ["thank you", "thanks"],
  ["sorry", "apologize", "apologise"],
];

const SYNONYMS: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    for (const word of group) map.set(word, group);
  }
  return map;
})();

/** Lowercases, strips punctuation and quotes, folds accents, collapses spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’']/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A deliberately small stemmer: enough for "bathing" and "dogs", no more. */
export function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 3 && word.endsWith("es") && /(sh|ch|x|s)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function contentWords(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((w) => w && !FILLER.has(w));
}

/** Levenshtein distance, early exit above `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const sa = stem(a);
  const sb = stem(b);
  if (sa === sb) return true;
  // Tolerate one typo-sized slip on longer words ("grandmother"/"grandmothers").
  return sa.length >= 6 && sb.length >= 6 && editDistance(sa, sb, 1) <= 1;
}

/** All accepted spellings of a target, including the caller's own extras. */
export function acceptedForms(target: string, extra: string[] = []): string[] {
  const base = normalize(target);
  const forms = new Set<string>([base, ...extra.map(normalize)]);
  for (const w of [base, ...contentWords(target)]) {
    for (const s of SYNONYMS.get(w) ?? []) forms.add(s);
  }
  return [...forms].filter(Boolean);
}

function phraseIn(heardWords: string[], phrase: string): boolean {
  const all = phrase.split(" ").filter(Boolean);
  const content = all.filter((w) => !FILLER.has(w));
  const want = content.length ? content : all;
  if (want.length === 0) return false;
  return want.every((w) => heardWords.some((h) => sameWord(h, w)));
}

/**
 * Compares Iris's reading with the target word.
 * - match: every content word of the target (or of one accepted form) was read
 * - close: some, but not all, content words of a multi-word target were read
 * - miss: Iris read something else
 * - nothing: Iris returned no text
 */
export function matchSign(target: string, irisText: string | null | undefined, extra: string[] = []): MatchResult {
  const heard = normalize(irisText ?? "");
  if (!heard) return { verdict: "nothing", heard: "" };
  const heardWords = heard.split(" ");
  const targetNorm = normalize(target);

  if (phraseIn(heardWords, targetNorm)) return { verdict: "match", heard };
  for (const form of acceptedForms(target, extra)) {
    if (form !== targetNorm && phraseIn(heardWords, form)) return { verdict: "match", heard, via: form };
  }

  const want = contentWords(target);
  if (want.length > 1 && want.some((w) => heardWords.some((h) => sameWord(h, w)))) {
    return { verdict: "close", heard };
  }
  return { verdict: "miss", heard };
}

/** The sentence a parent sees. Encouraging, and honest about what Iris read. */
export function feedbackLine(target: string, result: MatchResult): { headline: string; detail: string } {
  const heard = result.heard;
  switch (result.verdict) {
    case "match":
      return {
        headline: `Iris read: ${heard}. That's it.`,
        detail: result.via ? `"${result.via}" is how Iris writes the sign for ${target}.` : `That counts as "${target}".`,
      };
    case "close":
      return {
        headline: `Iris read: ${heard}. Nearly there.`,
        detail: `Part of "${target}" came through. Watch it once more and sign the whole thing.`,
      };
    case "miss":
      return {
        headline: `Iris read: ${heard}. Not quite.`,
        detail: `Watch the sign again, then try it a little slower, with your hands inside the frame.`,
      };
    case "nothing":
      return {
        headline: "Iris couldn't read a sign that time.",
        detail: "Try again with your face and hands well lit and inside the frame.",
      };
  }
}
