import { useEffect, useMemo, useState } from "preact/hooks";
import { go, type AppState } from "../app";
import type { Card, CardKind, CardSource } from "../lib/types";
import { CardRuleError, newId, saveCard, saveRecording, today } from "../lib/store";
import { TINTS } from "../lib/seed";
import { CameraFrame, countdownAndRecord, useCamera, type Take } from "./Camera";

const SECONDS = 4;

export function AddCard({ state, kind: kindParam, word: wordParam, replace }: { state: AppState; kind?: string; word?: string; replace?: string }) {
  const family = state.family!;
  const existing = replace ? state.cards.find((c) => c.id === replace) : undefined;
  const child = family.signer;

  const [word, setWord] = useState(existing?.word ?? wordParam ?? "");
  const [kind, setKind] = useState<CardKind>(existing?.kind ?? ((["name", "family", "everyday"].includes(kindParam ?? "") ? kindParam : "name") as CardKind));
  const [source, setSource] = useState<CardSource>(existing ? "recording" : "recording");
  const [signerName, setSignerName] = useState(existing?.signedBy?.name ?? child.name);
  const [signerAge, setSignerAge] = useState(existing?.signedBy?.age ? String(existing.signedBy.age) : child.age ? String(child.age) : "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [take, setTake] = useState<Take | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "countdown" | "recording">("idle");
  const [count, setCount] = useState(3);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const cam = useCamera();

  // The product's hard rule, in the UI: name and family signs can only be recorded.
  const mustRecord = kind !== "everyday";
  const effectiveSource: CardSource = mustRecord ? "recording" : source;
  const needsCamera = effectiveSource === "recording";

  useEffect(() => {
    if (!needsCamera) cam.stop();
  }, [needsCamera]);

  useEffect(() => () => takeUrl && URL.revokeObjectURL(takeUrl), [takeUrl]);

  const tint = useMemo(() => existing?.tint ?? TINTS[Math.floor(Math.random() * TINTS.length)], []);

  async function record() {
    setError("");
    try {
      setTake(null);
      // Let the camera frame mount again before attaching the stream to it.
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await cam.start();
      if (!cam.stream.current) return;
      const t = await countdownAndRecord(cam, SECONDS, setPhase, setCount, setSaid);
      setTake(t);
      setTakeUrl(URL.createObjectURL(t.blob));
    } catch (e) {
      setPhase("idle");
      setError((e as Error).message);
    }
  }

  async function save(e: Event) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      let recordingId = existing?.placeholder ? undefined : existing?.recordingId;
      if (effectiveSource === "recording") {
        if (!take && !recordingId) throw new CardRuleError(`Record the sign first. ${signerName || child.name} signs it to the camera for ${SECONDS} seconds.`);
        if (take) recordingId = (await saveRecording(take.blob, take.poster)).id;
      }
      const age = Number(signerAge);
      const card: Card = {
        id: existing?.id ?? newId("card"),
        word: word.trim(),
        kind,
        source: effectiveSource,
        signedBy: effectiveSource === "recording" ? { name: signerName.trim(), age: age > 0 && age < 120 ? age : undefined } : undefined,
        note: note.trim() || undefined,
        tip: existing?.tip,
        alsoReads: existing?.alsoReads,
        recordingId: effectiveSource === "recording" ? recordingId : undefined,
        placeholder: false,
        tint,
        day: existing?.day ?? today(),
        featured: existing?.featured,
        createdAt: existing?.createdAt ?? Date.now(),
        practice: existing?.practice ?? { count: 0, matched: 0 },
      };
      await saveCard(card);
      cam.stop();
      await state.reload();
      go(`#/card/${encodeURIComponent(card.id)}`);
    } catch (err) {
      setError(err instanceof CardRuleError ? err.message : "That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const who = signerName.trim() || child.name;

  return (
    <main id="main" class="wrap page">
      <a class="back" href={existing ? `#/card/${encodeURIComponent(existing.id)}` : "#/"}>← Back</a>
      <h1 tabIndex={-1} class="word-xl" style={{ fontSize: "clamp(34px, 9vw, 52px)" }}>
        {existing ? `Record "${existing.word}"` : "Add a word to the book"}
      </h1>
      <form onSubmit={save} noValidate>
        {!existing && (
          <>
            <div class="field">
              <label for="word">The word</label>
              <p class="hint" id="word-hint">As your family says it: "Oreo", "Nani", "bath time".</p>
              <input id="word" name="word" aria-describedby="word-hint" value={word} maxLength={60} required onInput={(e) => setWord(e.currentTarget.value)} />
            </div>

            <fieldset class="field">
              <legend>What kind of sign is it?</legend>
              {(
                [
                  ["name", "A name sign", "For a person or a pet. Recorded by the person who uses it, usually " + child.name + "."],
                  ["family", "Our own sign", "Something your family signs its own way."],
                  ["everyday", "An everyday word", "A standard sign. Record it, or let the Sign-Speak avatar show it."],
                ] as const
              ).map(([value, title, help]) => (
                <label class="choice" key={value}>
                  <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
                  <span>
                    <b>{title}</b>
                    <small>{help}</small>
                  </span>
                </label>
              ))}
            </fieldset>

            {kind === "name" && (
              <p class="tip" style={{ marginTop: 0 }}>
                <b>Name signs</b>are given, not made up. Our Words will never invent one or let the avatar sign one.
                Record {child.name} or the Deaf person who gave it.
              </p>
            )}

            {kind === "everyday" && (
              <fieldset class="field">
                <legend>Whose signing shows it?</legend>
                <label class="choice">
                  <input type="radio" name="source" value="recording" checked={source === "recording"} onChange={() => setSource("recording")} />
                  <span><b>Record it</b><small>{child.name}'s way becomes the reference.</small></span>
                </label>
                <label class="choice">
                  <input type="radio" name="source" value="avatar" checked={source === "avatar"} onChange={() => setSource("avatar")} />
                  <span><b>Use the Sign-Speak avatar</b><small>A practice aid for standard words. You can record {child.name}'s way later.</small></span>
                </label>
              </fieldset>
            )}
          </>
        )}

        {needsCamera && (
          <section aria-labelledby="rec-h">
            <h2 class="sec" id="rec-h">Record the sign</h2>
            <div class="row" style={{ gap: 12 }}>
              <div class="field" style={{ flex: "2 1 180px", margin: 0 }}>
                <label for="signer">Who is signing?</label>
                <input id="signer" value={signerName} onInput={(e) => setSignerName(e.currentTarget.value)} />
              </div>
              <div class="field" style={{ flex: "1 1 80px", margin: 0 }}>
                <label for="age">Age (optional)</label>
                <input id="age" type="number" inputMode="numeric" min={1} max={119} value={signerAge} onInput={(e) => setSignerAge(e.currentTarget.value)} />
              </div>
            </div>
            <p class="small">
              {who} signs to the camera for {SECONDS} seconds after a 3-2-1. The video stays on this device.
            </p>
            {take && takeUrl && phase === "idle" ? (
              <div class="frame">
                <span class="label">{who}'s take · on this device only</span>
                <video src={takeUrl} controls playsInline muted loop autoPlay aria-label={`${word || "The sign"}, signed by ${who}`} />
              </div>
            ) : (
              <CameraFrame cam={cam} label={phase === "recording" ? "Recording" : "Camera preview, mirrored"} phase={phase} count={count} seconds={SECONDS} />
            )}
            <p class="sr-only" aria-live="assertive">{said}</p>
            <div class="row" style={{ marginTop: 10 }}>
              {!cam.live && !take && (
                <button type="button" class="btn quiet" onClick={() => cam.start()}>Turn on the camera</button>
              )}
              <button type="button" class="btn quiet" onClick={record} disabled={phase !== "idle"} data-testid="record">
                {take ? "Record again" : `Record ${SECONDS} seconds`}
              </button>
            </div>
          </section>
        )}

        {!existing && (
          <div class="field">
            <label for="note">A note (optional)</label>
            <p class="hint" id="note-hint">In your words: "our dog", "what she asks when the TV is up".</p>
            <input id="note" aria-describedby="note-hint" value={note} maxLength={80} onInput={(e) => setNote(e.currentTarget.value)} />
          </div>
        )}

        {error && <p class="err" role="alert">{error}</p>}
        <div class="row" style={{ marginTop: 18 }}>
          <button class="btn" type="submit" disabled={saving || phase !== "idle"}>
            {saving ? "Saving…" : existing ? "Save the recording" : "Add to our book"}
          </button>
          <a class="btn quiet" href="#/">Cancel</a>
        </div>
      </form>
    </main>
  );
}
