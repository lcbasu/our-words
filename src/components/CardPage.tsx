import { useEffect, useRef, useState } from "preact/hooks";
import { go, type AppState } from "../app";
import { deleteCard } from "../lib/store";
import { bylineFor, irisCanCheck, practisedLabel } from "../lib/tonight";
import { openCamera, stopCamera } from "../lib/recorder";
import { SignVideo } from "./shared";

/** Name signs are practised by copying the person, side by side. Nothing is sent anywhere. */
function Mirror({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null;
    openCamera()
      .then((s) => {
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch((e: Error) => setError(e.message));
    return () => stopCamera(stream);
  }, []);
  return (
    <div style={{ marginTop: 14 }}>
      <div class="frame">
        <span class="label">Your mirror · nothing is recorded or sent</span>
        {error ? (
          <div class="placeholder-art" role="alert"><p class="note-hand">{error}</p></div>
        ) : (
          <video ref={video} class="mirror" autoPlay playsInline muted aria-label="Your camera, mirrored" />
        )}
      </div>
      <button class="btn quiet" style={{ marginTop: 10 }} onClick={onClose}>Close the mirror</button>
    </div>
  );
}

export function CardPage({ state, id }: { state: AppState; id: string }) {
  const card = state.cards.find((c) => c.id === id);
  const [mirror, setMirror] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (!card || !state.family) {
    return (
      <main id="main" class="wrap page">
        <a class="back" href="#/">← Back to the book</a>
        <h1 tabIndex={-1} class="word-xl">That card isn't here.</h1>
      </main>
    );
  }
  const signer = card.signedBy?.name ?? state.family.signer.name;

  async function remove() {
    await deleteCard(card!.id);
    await state.reload();
    go("#/");
  }

  return (
    <main id="main" class="wrap page">
      <a class="back" href="#/">← Back to the book</a>
      <article class="sheet">
        {card.featured && <span class="tape" aria-hidden="true" />}
        <SignVideo card={card} family={state.family} autoPlay />
        <h1 tabIndex={-1} class="word-xl">{card.kind === "name" ? `"${card.word}"` : card.word}</h1>
        <p class="byline">
          {bylineFor(card)} · {practisedLabel(card)}
        </p>
        {card.note && <p class="note-hand" style={{ margin: "8px 0 0" }}>{card.note}</p>}
        {card.tip && (
          <p class="tip">
            <b>{card.source === "recording" ? `${signer}'s tip` : "Tip"}</b>
            {card.tip}
          </p>
        )}
        {card.kind === "name" && (
          <p class="small" style={{ marginTop: 12 }}>
            A name sign belongs to the person it names, so Iris never grades it. Copy {signer} in the mirror, then
            show {signer} and ask.
          </p>
        )}
        {card.source === "avatar" && (
          <p class="small" style={{ marginTop: 12 }}>
            The avatar shows a standard sign. If {signer} signs it differently at home, record {signer}'s way and it
            becomes the reference.
          </p>
        )}

        <div class="row" style={{ marginTop: 16 }}>
          {irisCanCheck(card) ? (
            <a class="btn" href={`#/practice?card=${encodeURIComponent(card.id)}`}>Practise this word with Iris</a>
          ) : (
            <button class="btn" onClick={() => setMirror((m) => !m)} aria-expanded={mirror}>
              Copy it in the mirror
            </button>
          )}
          {card.source === "recording" && (
            <a class="btn quiet" href={`#/add?replace=${encodeURIComponent(card.id)}`}>
              {card.placeholder ? `Add ${signer}'s recording` : "Record it again"}
            </a>
          )}
          {card.source === "avatar" && (
            <a class="btn quiet" href={`#/add?replace=${encodeURIComponent(card.id)}`}>Record {signer}'s way</a>
          )}
        </div>
        {mirror && <Mirror onClose={() => setMirror(false)} />}
      </article>

      <div style={{ marginTop: 22 }}>
        {confirming ? (
          <div class="row" role="group" aria-label="Confirm removing this card">
            <span>Remove "{card.word}" and its recording from this device?</span>
            <button class="btn danger" onClick={remove}>Yes, remove it</button>
            <button class="btn quiet" onClick={() => setConfirming(false)}>Keep it</button>
          </div>
        ) : (
          <button class="btn quiet" onClick={() => setConfirming(true)}>Remove this card</button>
        )}
      </div>
    </main>
  );
}
