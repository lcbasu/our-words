import { useState } from "preact/hooks";
import { seedSample } from "../app";
import { saveFamily } from "../lib/store";

export function Welcome({ onDone }: { onDone: () => Promise<void> }) {
  const [own, setOwn] = useState(false);
  const [surname, setSurname] = useState("");
  const [child, setChild] = useState("");
  const [age, setAge] = useState("");
  const [error, setError] = useState("");

  async function sample() {
    await seedSample();
    await onDone();
    location.hash = "#/";
  }

  async function start(e: Event) {
    e.preventDefault();
    if (!surname.trim() || !child.trim()) {
      setError("Add your family name and your Deaf child's first name.");
      return;
    }
    const n = Number(age);
    await saveFamily({
      surname: surname.trim(),
      signer: { name: child.trim(), age: n > 0 && n < 120 ? n : undefined, deaf: true },
      members: [],
      sample: false,
      createdAt: Date.now(),
    });
    await onDone();
    location.hash = `#/add?kind=name&word=${encodeURIComponent(child.trim())}`;
  }

  return (
    <main id="main" class="wrap">
      <div class="welcome">
        <h1 tabIndex={-1}>
          Our Words, <i>in their own hands</i>
        </h1>
        <p class="lede">
          A sign dictionary your family writes together. Your Deaf child records the name signs and the words that are
          yours: the dog, Nani, bath time. Each night you practise three words from their day.
        </p>

        <div class="choices">
          <section class="sheet">
            <span class="tape" aria-hidden="true" />
            <h2>Look around with the Patels</h2>
            <p>A sample family: Aanya, who is 7 and Deaf, her parents, Nani, and Oreo the dog. Nothing to set up.</p>
            <button class="btn" onClick={sample} data-testid="sample">
              Open the Patels' book
            </button>
          </section>

          <section class="sheet">
            <h2>Start our family's book</h2>
            <p>It stays on this phone. No account, and your videos never leave the device unless you export them.</p>
            {!own ? (
              <button class="btn quiet" onClick={() => setOwn(true)} aria-expanded={own} data-testid="own">
                Start our book
              </button>
            ) : (
              <form onSubmit={start} noValidate>
                <div class="field">
                  <label for="surname">Family name</label>
                  <input id="surname" value={surname} autoComplete="family-name" onInput={(e) => setSurname(e.currentTarget.value)} />
                </div>
                <div class="row" style={{ gap: 12 }}>
                  <div class="field" style={{ flex: "2 1 180px", margin: 0 }}>
                    <label for="child">Your Deaf child's first name</label>
                    <input id="child" value={child} onInput={(e) => setChild(e.currentTarget.value)} />
                  </div>
                  <div class="field" style={{ flex: "1 1 80px", margin: 0 }}>
                    <label for="cage">Age (optional)</label>
                    <input id="cage" type="number" inputMode="numeric" min={1} max={119} value={age} onInput={(e) => setAge(e.currentTarget.value)} />
                  </div>
                </div>
                {error && <p class="err" role="alert">{error}</p>}
                <button class="btn" type="submit" style={{ marginTop: 14 }}>
                  Start, with their name sign
                </button>
              </form>
            )}
          </section>
        </div>

        <p class="small" style={{ marginTop: 26 }}>
          Our Words never makes up a name sign. The Sign-Speak avatar only shows standard everyday words, as a practice
          aid. Deaf people are the teachers; <a href="#/about">find a Deaf-led ASL class</a>.
        </p>
      </div>
    </main>
  );
}
