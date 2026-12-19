// The family book lives only on this device, in IndexedDB. Nothing here is
// ever sent to a server; export/import moves it between devices as a file.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Card, Family, FamilyBookFile, PracticeEntry, Recording } from "./types";

interface OurWordsDB extends DBSchema {
  meta: { key: string; value: { key: string; value: unknown } };
  cards: { key: string; value: Card; indexes: { byDay: string } };
  recordings: { key: string; value: Recording };
  practice: { key: string; value: PracticeEntry; indexes: { byCard: string } };
}

export const DB_NAME = "our-words";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<OurWordsDB>> | null = null;

export function db(): Promise<IDBPDatabase<OurWordsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<OurWordsDB>(DB_NAME, DB_VERSION, {
      upgrade(d) {
        d.createObjectStore("meta", { keyPath: "key" });
        const cards = d.createObjectStore("cards", { keyPath: "id" });
        cards.createIndex("byDay", "day");
        d.createObjectStore("recordings", { keyPath: "id" });
        const practice = d.createObjectStore("practice", { keyPath: "id" });
        practice.createIndex("byCard", "cardId");
      },
    });
  }
  return dbPromise;
}

/** For tests: forget the open connection so a fresh database can be used. */
export async function resetConnection(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

export class CardRuleError extends Error {}

/**
 * The rules every card must follow. The first one is the product's hard rule:
 * a name sign comes only from a person's own recording, never from the avatar.
 */
export function validateCard(card: Card): void {
  if (!card.word.trim()) throw new CardRuleError("A card needs a word.");
  if (card.word.length > 60) throw new CardRuleError("Keep the word under 60 characters.");
  if (card.kind === "name" && card.source !== "recording") {
    throw new CardRuleError("Name signs only come from your family's own recording. Our Words never makes one up.");
  }
  if (card.kind === "family" && card.source !== "recording") {
    throw new CardRuleError("A family sign is signed your family's way, so it needs a recording.");
  }
  if (card.source === "recording") {
    if (!card.signedBy?.name.trim()) throw new CardRuleError("Say who signed it.");
    if (!card.recordingId && !card.placeholder) throw new CardRuleError("Record the sign first.");
  }
}

export function newId(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint8Array(8));
  return `${prefix}_${Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function today(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// ---- family -------------------------------------------------------------

export async function getFamily(): Promise<Family | null> {
  const row = await (await db()).get("meta", "family");
  return (row?.value as Family | undefined) ?? null;
}

export async function saveFamily(family: Family): Promise<void> {
  await (await db()).put("meta", { key: "family", value: family });
}

// ---- cards --------------------------------------------------------------

export async function listCards(): Promise<Card[]> {
  const cards = await (await db()).getAll("cards");
  return cards.sort((a, b) => Number(b.featured ?? 0) - Number(a.featured ?? 0) || b.createdAt - a.createdAt);
}

export async function getCard(id: string): Promise<Card | undefined> {
  return (await db()).get("cards", id);
}

export async function saveCard(card: Card): Promise<Card> {
  validateCard(card);
  await (await db()).put("cards", card);
  return card;
}

export async function deleteCard(id: string): Promise<void> {
  const d = await db();
  const card = await d.get("cards", id);
  const tx = d.transaction(["cards", "recordings"], "readwrite");
  await tx.objectStore("cards").delete(id);
  if (card?.recordingId) await tx.objectStore("recordings").delete(card.recordingId);
  await tx.done;
}

// ---- recordings ---------------------------------------------------------

export async function saveRecording(blob: Blob, poster?: string): Promise<Recording> {
  const rec: Recording = { id: newId("rec"), blob, mimeType: blob.type || "video/webm", poster, createdAt: Date.now() };
  await (await db()).put("recordings", rec);
  return rec;
}

export async function getRecording(id: string): Promise<Recording | undefined> {
  return (await db()).get("recordings", id);
}

// ---- practice -----------------------------------------------------------

export async function logPractice(cardId: string, heard: string, verdict: string, adapter: string): Promise<Card | undefined> {
  const d = await db();
  const tx = d.transaction(["cards", "practice"], "readwrite");
  const entry: PracticeEntry = { id: newId("prc"), cardId, at: Date.now(), heard, verdict, adapter };
  await tx.objectStore("practice").put(entry);
  const card = await tx.objectStore("cards").get(cardId);
  if (card) {
    card.practice = {
      count: card.practice.count + 1,
      matched: card.practice.matched + (verdict === "match" ? 1 : 0),
      lastAt: entry.at,
      lastHeard: heard,
    };
    await tx.objectStore("cards").put(card);
  }
  await tx.done;
  return card;
}

export async function listPractice(): Promise<PracticeEntry[]> {
  return (await db()).getAll("practice");
}

// ---- wipe ---------------------------------------------------------------

export async function clearBook(): Promise<void> {
  const d = await db();
  const tx = d.transaction(["meta", "cards", "recordings", "practice"], "readwrite");
  await Promise.all([
    tx.objectStore("meta").clear(),
    tx.objectStore("cards").clear(),
    tx.objectStore("recordings").clear(),
    tx.objectStore("practice").clear(),
  ]);
  await tx.done;
}

// ---- export / import ----------------------------------------------------

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(out);
}

function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function exportBook(): Promise<FamilyBookFile> {
  const d = await db();
  const recordings = await d.getAll("recordings");
  return {
    format: "our-words.family-book",
    version: 1,
    exportedAt: new Date().toISOString(),
    family: await getFamily(),
    cards: await d.getAll("cards"),
    practice: await d.getAll("practice"),
    recordings: await Promise.all(
      recordings.map(async (r) => ({
        id: r.id,
        mimeType: r.mimeType,
        poster: r.poster,
        createdAt: r.createdAt,
        data: await blobToBase64(r.blob),
      })),
    ),
  };
}

export class ImportError extends Error {}

export function parseBookFile(text: string): FamilyBookFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ImportError("That file isn't a family book. Choose a file exported from Our Words.");
  }
  const file = parsed as Partial<FamilyBookFile>;
  if (file?.format !== "our-words.family-book" || file.version !== 1 || !Array.isArray(file.cards)) {
    throw new ImportError("That file isn't a family book. Choose a file exported from Our Words.");
  }
  for (const card of file.cards) validateCard(card);
  return file as FamilyBookFile;
}

/** Replaces the book on this device with the one in the file. */
export async function importBook(file: FamilyBookFile): Promise<void> {
  await clearBook();
  const d = await db();
  const tx = d.transaction(["meta", "cards", "recordings", "practice"], "readwrite");
  if (file.family) await tx.objectStore("meta").put({ key: "family", value: file.family });
  for (const c of file.cards) await tx.objectStore("cards").put(c);
  for (const p of file.practice ?? []) await tx.objectStore("practice").put(p);
  for (const r of file.recordings ?? []) {
    await tx.objectStore("recordings").put({
      id: r.id,
      mimeType: r.mimeType,
      poster: r.poster,
      createdAt: r.createdAt,
      blob: base64ToBlob(r.data, r.mimeType),
    });
  }
  await tx.done;
}
