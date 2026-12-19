import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { AppState } from "../app";
import type { Card } from "../lib/types";
import { feedbackLine, matchSign, type MatchResult } from "../lib/match";
import { recognize, FriendlyError } from "../lib/api";
import { logPractice, today } from "../lib/store";
import { irisCanCheck, tonightsWords } from "../lib/tonight";
import { CameraFrame, countdownAndRecord, useCamera } from "./Camera";
import { canRecordMp4 } from "../lib/recorder";
import { SignVideo } from "./shared";

// Measured on the live API (19 Dec 2026): a single 2.4 s sign came back empty;
// the same sign done twice in about 6 s read as "Hello!". So parents sign twice.
const SECONDS = 6;

type Step = "intro" | "camera" | "reading" | "result" | "error";

export function Practice({ state, cardId }: { state: AppState; cardId?: string }) {
  const family = state.family!;
  const signer = family.signer.name;
  // Fix the list when the session starts, so practising doesn't reshuffle it.
  const words = useMemo<Card[]>(() => {
    const one = cardId ? state.cards.find((c) => c.id === cardId && irisCanCheck(c)) : undefined;
    return one ? [one] : tonightsWords(state.cards, today());
  }, []);

  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>("intro");
  const [phase, setPhase] = useState<"idle" | "countdown" | "recording">("idle");
  const [count, setCount] = useState(3);
  const [said, setSaid] = useState("");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [fallback, setFallback] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(1);
  const [done, setDone] = useState<{ word: string; verdict: string }[]>([]);
  const cam = useCamera();
  const abort = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const card = words[index];
  const demo = state.status?.adapter !== "live";

  if (!card) {
    return (
      <main id="main" class="wrap page">
        <a class="back" href="#/">← Back to the book</a>
        {words.length ? (
          <>
            <h1 tabIndex={-1} class="word-xl">That's tonight done.</h1>
            <p>{done.length ? `You practised ${done.map((d) => d.word).join(", ")}. Try them on ${signer} tomorrow.` : "Come back tomorrow for three more."}</p>
          </>
        ) : (
          <>
            <h1 tabIndex={-1} class="word-xl">Nothing to practise yet.</h1>
            <p>Add a word from {signer}'s day and it will show up here tonight.</p>
          </>
        )}
      </main>
    );
  }

  async function go() {
    setError("");
    setResult(null);
    setStep("camera");
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    await cam.start();
    if (!cam.stream.current) {
      setStep("error");
      setError("The camera didn't start. Allow the camera for this site and try again.");
      return;
    }
    try {
      const { blob } = await countdownAndRecord(cam, SECONDS, setPhase, setCount, setSaid);
      setStep("reading");
      setSaid("Iris is reading your sign.");
      abort.current = new AbortController();
      const reading = await recognize(blob, card.word, attempt, abort.current.signal);
      const r = matchSign(card.word, reading.text, card.alsoReads);
      setResult(r);
      setFallback(reading.fallback ?? "");
      setStep("result");
      setAttempt((a) => a + 1);
      await logPractice(card.id, r.heard, r.verdict, reading.adapter);
      setDone((d) => [...d.filter((x) => x.word !== card.word), { word: card.word, verdict: r.verdict }]);
      void state.reload();
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return;
      setPhase("idle");
      setStep("error");
      setError(e instanceof FriendlyError ? e.message : (e as Error).message || "Something went wrong. Try again.");
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setStep("intro");
    setResult(null);
    setAttempt(1);
    if (index + 1 >= words.length) cam.stop();
  }

  const fb = result ? feedbackLine(card.word, result) : null;
  const finished = index >= words.length - 1 && step === "result";
  const reference = card.source === "recording" ? `how ${card.signedBy?.name ?? signer} signs it` : "how the avatar signs it";

  return (
    <main id="main" class="wrap page">
      <a class="back" href="#/">← Back to the book</a>
      <h1 tabIndex={-1} class="sr-only">Practise with Iris</h1>
      {words.length > 1 && (
        <div class="steps" aria-label={`Word ${index + 1} of ${words.length}`} role="img">
          {words.map((_, i) => (
            <i class={i < index ? "d" : i === index ? "on" : ""} />
          ))}
        </div>
      )}
      <p class="small" style={{ margin: 0 }}>
        {words.length > 1 ? `Tonight, word ${index + 1} of ${words.length}` : "Practice"}
      </p>
      <h2 class="word-xl" tabIndex={-1} data-testid="target">{card.word}</h2>
      {card.note && <p class="note-hand" style={{ margin: "0 0 8px" }}>{card.note}</p>}
      {demo && (
        <p class="demo-note" data-testid="demo-note">
          Demo mode. Iris isn't connected yet, so the reading below is a canned sample. Your clip is sent and thrown away
          without being analysed.
        </p>
      )}

      {step === "intro" && (
        <section class="sheet">
          <p style={{ marginTop: 0 }}>Watch {reference} first. Then sign it to the camera twice, with a short pause between. Iris tells you what it read.</p>
          <SignVideo card={card} family={family} />
          {card.tip && <p class="tip"><b>{card.source === "recording" ? `${card.signedBy?.name}'s tip` : "Tip"}</b>{card.tip}</p>}
          <div class="row" style={{ marginTop: 14 }}>
            <button class="btn" onClick={go} data-testid="ready">I'm ready, start the camera</button>
            {words.length > 1 && <button class="btn quiet" onClick={next}>Skip this word</button>}
          </div>
          <p class="small">Six seconds of video, no sound. {demo ? "" : "Iris reads it and nothing is kept on our server."}</p>
          {!demo && !canRecordMp4() && (
            <p class="demo-note" role="note">
              This browser records a video format Iris can't read yet. Practise in Chrome, Edge or Safari.
            </p>
          )}
        </section>
      )}

      {(step === "camera" || step === "reading") && (
        <section class="sheet">
          <CameraFrame
            cam={cam}
            label={phase === "recording" ? `Sign "${card.word}" twice` : step === "reading" ? "Iris is reading…" : "Get ready"}
            phase={phase}
            count={count}
            seconds={SECONDS}
          />
          {step === "reading" && <p class="note-hand" role="status" style={{ marginBottom: 0 }}>Iris is reading your sign…</p>}
        </section>
      )}
      <p class="sr-only" aria-live="assertive">{said}</p>

      {step === "error" && (
        <section class="sheet">
          <p class="err" role="alert">{error}</p>
          <div class="row">
            <button class="btn" onClick={go}>Try again</button>
            <button class="btn quiet" onClick={() => setStep("intro")}>Watch it first</button>
          </div>
        </section>
      )}

      {step === "result" && fb && result && (
        <section class="sheet">
          <div class={`result ${result.verdict}`} ref={resultRef} tabIndex={-1} aria-live="polite" data-testid="result">
            <p class="head">{fb.headline}</p>
            <p>{fb.detail}</p>
          </div>
          {fallback && <p class="demo-note" data-testid="fallback-note">{fallback}</p>}
          <h3 class="sec">Here's {reference}</h3>
          <SignVideo card={card} family={family} autoPlay />
          <div class="row" style={{ marginTop: 14 }}>
            {finished ? (
              <a class="btn" href="#/" data-testid="finish">Done for tonight</a>
            ) : (
              <button class="btn" onClick={next} data-testid="next">Next word</button>
            )}
            <button class="btn quiet" onClick={go} data-testid="again">Sign it again</button>
          </div>
          {finished && done.length > 0 && (
            <p class="note-hand" style={{ marginTop: 16 }}>
              Tonight you practised {done.map((d) => d.word).join(", ")}. Try them on {signer} tomorrow.
            </p>
          )}
        </section>
      )}

      <p class="foot">
        Iris is a practice aid. {signer}, and the Deaf adults in {signer}'s life, are the real teachers.
      </p>
    </main>
  );
}
