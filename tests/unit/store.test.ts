import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearBook, deleteCard, exportBook, getCard, getFamily, getRecording, importBook, ImportError, listCards,
  listPractice, logPractice, parseBookFile, resetConnection, saveCard, saveFamily, saveRecording, CardRuleError,
} from "../../src/lib/store";
import { samplePatels } from "../../src/lib/seed";

async function seed() {
  const { family, cards } = samplePatels(new Date("2026-12-19T19:00:00"));
  await saveFamily(family);
  for (const c of cards) await saveCard(c);
  return { family, cards };
}

beforeEach(async () => {
  await clearBook();
});

describe("store", () => {
  it("saves and lists the family and cards, featured first", async () => {
    await seed();
    expect((await getFamily())?.surname).toBe("Patel");
    const cards = await listCards();
    expect(cards).toHaveLength(12);
    expect(cards[0].word).toBe("Oreo");
  });

  it("refuses to save an avatar name sign", async () => {
    const { cards } = await seed();
    await expect(saveCard({ ...cards[0], source: "avatar" })).rejects.toBeInstanceOf(CardRuleError);
  });

  it("stores a recording and deletes it with its card", async () => {
    const { cards } = await seed();
    const rec = await saveRecording(new Blob([new Uint8Array([1, 2, 3])], { type: "video/mp4" }), "data:image/jpeg;base64,AA==");
    await saveCard({ ...cards[1], placeholder: false, recordingId: rec.id });
    expect((await getRecording(rec.id))?.mimeType).toBe("video/mp4");
    await deleteCard(cards[1].id);
    expect(await getCard(cards[1].id)).toBeUndefined();
    expect(await getRecording(rec.id)).toBeUndefined();
  });

  it("logs practice and updates the card's counts", async () => {
    const { cards } = await seed();
    const milk = cards.find((c) => c.word === "milk")!;
    await logPractice(milk.id, "more", "miss", "demo");
    const after = await logPractice(milk.id, "milk", "match", "demo");
    expect(after?.practice.count).toBe(milk.practice.count + 2);
    expect(after?.practice.matched).toBe(milk.practice.matched + 1);
    expect(after?.practice.lastHeard).toBe("milk");
    expect(await listPractice()).toHaveLength(2);
  });

  it("round-trips the whole book, recordings included, through export and import", async () => {
    const { cards } = await seed();
    const rec = await saveRecording(new Blob([new Uint8Array([9, 8, 7, 6])], { type: "video/webm" }));
    await saveCard({ ...cards[2], placeholder: false, recordingId: rec.id });
    await logPractice(cards[5].id, "bath", "match", "demo");
    const file = await exportBook();
    expect(file.format).toBe("our-words.family-book");
    expect(file.recordings).toHaveLength(1);

    const text = JSON.stringify(file);
    await clearBook();
    expect(await listCards()).toHaveLength(0);

    await importBook(parseBookFile(text));
    expect(await listCards()).toHaveLength(12);
    expect((await getFamily())?.signer.name).toBe("Aanya");
    const back = await getRecording(rec.id);
    expect(new Uint8Array(await back!.blob.arrayBuffer())).toEqual(new Uint8Array([9, 8, 7, 6]));
    expect(await listPractice()).toHaveLength(1);
  });

  it("rejects files that are not family books", () => {
    expect(() => parseBookFile("not json")).toThrow(ImportError);
    expect(() => parseBookFile(JSON.stringify({ format: "other" }))).toThrow(ImportError);
  });

  it("rejects an imported book that breaks the name-sign rule", async () => {
    const { cards } = await seed();
    const file = await exportBook();
    file.cards = [{ ...cards[0], source: "avatar" }];
    expect(() => parseBookFile(JSON.stringify(file))).toThrow(CardRuleError);
  });

  it("survives a reconnect", async () => {
    await seed();
    await resetConnection();
    expect(await listCards()).toHaveLength(12);
  });
});
