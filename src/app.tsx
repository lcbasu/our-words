import { useCallback, useEffect, useState } from "preact/hooks";
import type { Card, Family } from "./lib/types";
import { getFamily, listCards, saveCard, saveFamily } from "./lib/store";
import { samplePatels } from "./lib/seed";
import { getStatus, type Status } from "./lib/api";
import { Book } from "./components/Book";
import { CardPage } from "./components/CardPage";
import { AddCard } from "./components/AddCard";
import { Practice } from "./components/Practice";
import { Welcome } from "./components/Welcome";
import { About } from "./components/About";

export type Route =
  | { name: "book" }
  | { name: "card"; id: string }
  | { name: "add"; kind?: string; word?: string; replace?: string }
  | { name: "practice"; id?: string }
  | { name: "about" };

export function parseRoute(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const q = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);
  switch (parts[0]) {
    case "card":
      return parts[1] ? { name: "card", id: decodeURIComponent(parts[1]) } : { name: "book" };
    case "add":
      return { name: "add", kind: q.get("kind") ?? undefined, word: q.get("word") ?? undefined, replace: q.get("replace") ?? undefined };
    case "practice":
      return { name: "practice", id: q.get("card") ?? undefined };
    case "about":
      return { name: "about" };
    default:
      return { name: "book" };
  }
}

export function go(hash: string) {
  location.hash = hash;
}

export async function seedSample(): Promise<void> {
  const { family, cards } = samplePatels();
  await saveFamily(family);
  for (const c of cards) await saveCard(c);
}

export interface AppState {
  family: Family | null;
  cards: Card[];
  status: Status | null;
  reload: () => Promise<void>;
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [family, setFamily] = useState<Family | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [ready, setReady] = useState(false);

  const reload = useCallback(async () => {
    setFamily(await getFamily());
    setCards(await listCards());
  }, []);

  useEffect(() => {
    reload().finally(() => setReady(true));
    getStatus().then(setStatus).catch(() => setStatus(null));
    const onHash = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
      // Move focus to the new page's heading for screen reader and keyboard users.
      requestAnimationFrame(() => document.querySelector<HTMLElement>("#main h1, #main h2")?.focus());
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, [reload]);

  if (!ready) return <main id="main" class="wrap" aria-busy="true" />;

  const state: AppState = { family, cards, status, reload };

  if (!family && route.name !== "about") return <Welcome onDone={reload} />;

  switch (route.name) {
    case "card":
      return <CardPage state={state} id={route.id} />;
    case "add":
      return <AddCard state={state} kind={route.kind} word={route.word} replace={route.replace} />;
    case "practice":
      return <Practice state={state} cardId={route.id} />;
    case "about":
      return <About state={state} />;
    default:
      return <Book state={state} />;
  }
}
