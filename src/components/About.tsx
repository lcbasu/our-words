import { useState } from "preact/hooks";
import type { AppState } from "../app";
import { clearBook, exportBook, importBook, ImportError, parseBookFile, CardRuleError } from "../lib/store";
import { ModeBadge } from "./shared";

export function About({ state }: { state: AppState }) {
  const { family } = state;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  const signer = family?.signer.name ?? "your child";

  async function doExport() {
    setError("");
    const file = await exportBook();
    const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
    const a = document.createElement("a");
    const name = (family?.surname ?? "family").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = URL.createObjectURL(blob);
    a.download = `our-words-${name}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setMessage(`Saved ${file.cards.length} cards and ${file.recordings.length} recordings to a file. Keep it somewhere safe.`);
  }

  async function doImport(e: Event) {
    setError("");
    setMessage("");
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      const book = parseBookFile(await f.text());
      await importBook(book);
      await state.reload();
      setMessage(`Opened the ${book.family?.surname ?? ""} family book: ${book.cards.length} cards.`);
    } catch (err) {
      setError(err instanceof ImportError || err instanceof CardRuleError ? err.message : "That file couldn't be opened.");
    } finally {
      input.value = "";
    }
  }

  async function wipe() {
    await clearBook();
    await state.reload();
    location.hash = "#/";
  }

  return (
    <main id="main" class="wrap page">
      <a class="back" href="#/">← Back to the book</a>
      <h1 tabIndex={-1} class="word-xl" style={{ fontSize: "clamp(34px, 9vw, 52px)" }}>About Our Words</h1>
      <ModeBadge status={state.status} />

      <h2 class="sec">Who teaches whom</h2>
      <p>
        {signer} is the expert in {signer}'s language. Our Words puts {signer}'s own recordings first, and never makes up
        a name sign: name signs are given by Deaf people, and they only get into this book from a real recording.
      </p>
      <p>
        The Sign-Speak avatar shows standard everyday words so you have something to copy on the nights nobody can show
        you. It is a practice aid. The World Federation of the Deaf and WASLI advise against using avatars in place of
        human signers, and we agree (
        <a href="https://wasli.org/news/wfd-wasli-statement-use-signing-avatars/" rel="noopener" target="_blank">read their statement</a>).
      </p>
      <h3 class="sec">Learn from Deaf teachers</h3>
      <ul>
        <li>
          <a href="https://www.gallaudet.edu/asl-connect/" rel="noopener" target="_blank">Gallaudet ASL Connect</a>: online
          ASL courses taught by Deaf faculty, with a free starter course.
        </li>
        <li>
          <a href="https://www.nad.org/" rel="noopener" target="_blank">National Association of the Deaf</a>: resources for
          families and the wider Deaf community.
        </li>
        <li>Your state's school for the Deaf: many run family sign classes and Deaf mentor visits at home.</li>
      </ul>

      <h2 class="sec">How Iris checks your signing</h2>
      <p>
        When you practise, about three seconds of video (no sound) goes to Sign-Speak's IRIS 5 model, which writes down in
        English what it read. Our Words compares that with the word you were practising, allowing for synonyms like
        "mother" for "mum", and tells you exactly what Iris read. Iris never grades name signs.
      </p>

      <h2 class="sec">Privacy</h2>
      <ul>
        <li>Your family book, cards and recordings stay in this browser, on this device. There is no account.</li>
        <li>Practice clips are sent only for reading. Our server never stores them. Sign-Speak's documentation says job results are removed after 30 days.</li>
        <li>Recordings of {signer} never leave the device unless you export the book.</li>
      </ul>

      <h2 class="sec">Your family book file</h2>
      <p>Move the book to another phone, or keep a copy. The file includes the recordings.</p>
      <div class="row">
        <button class="btn" onClick={doExport} disabled={!family} data-testid="export">Save the book to a file</button>
        <label class="btn quiet" style={{ position: "relative" }}>
          Open a book file
          <input type="file" accept="application/json,.json" onChange={doImport} class="sr-only" data-testid="import" />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p class="err" role="alert">{error}</p>}

      {family && (
        <div style={{ marginTop: 26 }}>
          {confirmWipe ? (
            <div class="row" role="group" aria-label="Confirm starting over">
              <span>This removes every card and recording from this device. Export first if you want to keep them.</span>
              <button class="btn danger" onClick={wipe}>Remove everything</button>
              <button class="btn quiet" onClick={() => setConfirmWipe(false)}>Keep the book</button>
            </div>
          ) : (
            <button class="btn quiet" onClick={() => setConfirmWipe(true)}>Start over</button>
          )}
        </div>
      )}

      <p class="foot">
        Made for the IRIS 5 Sign-Speak hackathon. Open source under the MIT licence:{" "}
        <a href="https://github.com/lcbasu/our-words" rel="noopener" target="_blank">github.com/lcbasu/our-words</a>.
      </p>
    </main>
  );
}
