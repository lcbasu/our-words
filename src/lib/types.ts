export type CardKind =
  /** A person's or pet's name sign. Only ever comes from that family's own recording. */
  | "name"
  /** A sign the family made up or uses its own way ("bath time" as Aanya signs it). */
  | "family"
  /** A standard everyday word. May use the Sign-Speak avatar as its reference. */
  | "everyday";

export type CardSource = "recording" | "avatar";

export interface Signer {
  name: string;
  age?: number;
  deaf?: boolean;
}

export interface PracticeStats {
  count: number;
  matched: number;
  lastAt?: number;
  lastHeard?: string;
}

export interface Card {
  id: string;
  word: string;
  kind: CardKind;
  source: CardSource;
  /** Who signed the reference recording. Required when source is "recording". */
  signedBy?: Signer;
  /** Short line about the word, in the family's voice ("our dog"). */
  note?: string;
  /** A family's own tip for signing it. */
  tip?: string;
  /** Extra English words that should count as this sign. */
  alsoReads?: string[];
  /** Id of the video blob in the recordings store. */
  recordingId?: string;
  /** Seeded card waiting for a real recording. Shown as a labelled placeholder. */
  placeholder?: boolean;
  /** Card background tint, from the paper palette. */
  tint: string;
  /** Day the word came up (YYYY-MM-DD). Feeds "Tonight: 3 words". */
  day: string;
  featured?: boolean;
  createdAt: number;
  practice: PracticeStats;
}

export interface Family {
  surname: string;
  /** The Deaf child (or adult) whose words these are. */
  signer: Signer;
  members: { name: string; relation: string }[];
  sample: boolean;
  createdAt: number;
}

export interface Recording {
  id: string;
  blob: Blob;
  mimeType: string;
  /** JPEG data URL of a frame, shown on the card. */
  poster?: string;
  createdAt: number;
}

export interface PracticeEntry {
  id: string;
  cardId: string;
  at: number;
  heard: string;
  verdict: string;
  adapter: string;
}

export interface FamilyBookFile {
  format: "our-words.family-book";
  version: 1;
  exportedAt: string;
  family: Family | null;
  cards: Card[];
  practice: PracticeEntry[];
  recordings: { id: string; mimeType: string; poster?: string; createdAt: number; data: string }[];
}
