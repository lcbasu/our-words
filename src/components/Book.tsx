import type { AppState } from "../app";
import type { Card, Family } from "../lib/types";
import { today } from "../lib/store";
import { bylineFor, practisedLabel, tonightsWords } from "../lib/tonight";
import { CardArt, ModeBadge, usePoster } from "./shared";

function Tile({ card, family, isToday }: { card: Card; family: Family; isToday: boolean }) {
  const poster = usePoster(card);
  return (
    <li class={`card ${card.featured ? "big" : ""}`} data-testid="card">
      {card.featured && <span class="tape" aria-hidden="true" />}
      <a href={`#/card/${encodeURIComponent(card.id)}`} class="card-link" style={{ color: "inherit", textDecoration: "none", display: "flex", flexDirection: "column", flex: 1 }}>
        <div class="v">
          <CardArt card={card} family={family} poster={poster} />
        </div>
        <div class="w">
          {card.kind === "name" ? `"${card.word}"` : card.word}
          {card.note && card.featured && <span class="note"> ({card.note})</span>}
        </div>
        <div class="by">{bylineFor(card)}</div>
        <div class="prac">{isToday && card.practice.count === 0 ? <span class="new">new tonight</span> : practisedLabel(card)}</div>
      </a>
    </li>
  );
}

export function Book({ state }: { state: AppState }) {
  const { family, cards, status } = state;
  if (!family) return null;
  const day = today();
  const tonight = tonightsWords(cards, day);
  const recordedBy = cards.filter((c) => c.source === "recording" && c.signedBy?.name === family.signer.name).length;
  const signer = family.signer.name;

  return (
    <>
      <main id="main" class="wrap">
        <header class="mast">
          <h1 tabIndex={-1}>
            Our Words <span class="fam">— {`the ${family.surname} family`}</span>
          </h1>
          <p class="meta">
            {cards.length} {cards.length === 1 ? "sign" : "signs"} · {recordedBy} recorded by {signer}
          </p>
        </header>
        <nav class="topnav" aria-label="Book">
          <a href="#/add">Add a word</a>
          <a href="#/about">About, privacy and your file</a>
        </nav>
        <ModeBadge status={status} />
        {family.sample && (
          <p class="small" style={{ marginTop: 0 }}>
            This is a sample family. The Patels' recordings are placeholders until real signers record them.
          </p>
        )}

        <h2 class="sr-only">Our signs</h2>
        <ul class="cards">
          {cards.map((c) => (
            <Tile key={c.id} card={c} family={family} isToday={c.day === day} />
          ))}
          <li class="card add-card">
            <a href="#/add" style={{ color: "inherit", textDecoration: "none" }}>
              <div class="w">+ add a word</div>
              <div class="by">a name sign, a family sign, or a word from today</div>
            </a>
          </li>
        </ul>
        <p class="foot">
          The avatar is a practice aid, never a replacement for {signer} or for Deaf teachers.{" "}
          <a href="#/about">Find a Deaf-led ASL class</a>.
        </p>
      </main>

      {tonight.length > 0 && (
        <aside class="bar" aria-label="Tonight's practice">
          <div class="in">
            <p class="t" style={{ margin: 0 }}>
              <b>Tonight: {tonight.length} words from {signer}'s day</b>
              {tonight.map((c) => c.word).join(", ")}
            </p>
            <a class="btn" href="#/practice" data-testid="practise">
              Practise with Iris
            </a>
          </div>
        </aside>
      )}
    </>
  );
}
