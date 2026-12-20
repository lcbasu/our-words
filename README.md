# Our Words

A family's own sign dictionary, for hearing families of Deaf children.

The Deaf child, or a Deaf adult, records the family's **name signs** and personal words: the dog, Nani, bath time. The Sign-Speak avatar shows the remaining everyday words, as a practice aid. Each night, parents practise **3 words from today**: they sign to the camera, and Sign-Speak's IRIS 5 model says what it read.

**Live:** https://our-words.pages.dev · Entry to the IRIS 5 Sign-Speak hackathon (Dec 2026).

## The rule it never breaks

Our Words never invents a name sign. Name signs and family signs come only from a person's own recording. The avatar can't sign them, Iris never grades them, and the rule is enforced in code (`validateCard` in `src/lib/store.ts`, with tests).

## Where it sits

| Product | What it does well | What it leaves |
| --- | --- | --- |
| NVIDIA Signs | An avatar demonstrates, the webcam checks you | A fixed starter set of generic signs |
| PopSign | A game for hearing parents, 500+ first-words signs | Fixed vocabulary, not your family's |
| The ASL App | Deaf-made library of 2,500+ signs, slow motion | It never watches you back |
| **Our Words** | Your family's own words, signed by your child, checked by IRIS 5 | Needs a real Deaf signer to record the family's signs |

## Deaf-community stance

The WFD and WASLI advise against avatars as replacements for human signers. In Our Words the avatar is labelled a practice aid, the child's own recordings come first, Iris never judges a name sign, and the app links to Deaf-led ASL classes. The sample family's recordings are labelled placeholders: no one's signing is faked.

## How it works

| Part | Where | Notes |
| --- | --- | --- |
| App | `src/` (Preact + Vite) | Mobile first. Family book in IndexedDB on the device. Export/import as a JSON file with recordings. |
| Practice | `src/components/Practice.tsx` | 6 s clip, video only, the parent signs the word twice; recorded as MP4 and matched to the target with synonyms (`src/lib/match.ts`). |
| Recognition | `functions/api/recognize` | `POST /v1/sign/translations` with inline base64 video, model `iris.5.glance`; the browser polls `GET /v1/sign/translations/{id}` through the function. Video is never stored by our server. |
| Avatar | `functions/api/avatar` | `POST /v1/sign/generations`, cached per word in Workers KV so credits are spent once per word for everyone. |
| Adapters | `src/server/adapters.ts` | `live` switches on when the `SIGN_SPEAK_API_KEY` secret exists; otherwise a labelled `demo` adapter returns canned answers. If Sign-Speak answers 402 (no credits), practice falls back to a canned answer that says so. `GET /api/status` says which is active. |
| Guard rails | `src/server/http.ts` | Daily caps on paid calls (`RECOGNIZE_DAILY_LIMIT`, `AVATAR_DAILY_LIMIT`). |

## Live check (19 Dec 2026)

Run against production with CC-licensed Wikimedia Commons clips (test only, never shown as anyone's family signing):

| Clip | Sent as | IRIS 5 read |
| --- | --- | --- |
| [Hello1.ogv](https://commons.wikimedia.org/wiki/File:Hello1.ogv) (E5SUON, CC BY-SA 3.0), 3 s through Chrome's MediaRecorder | WebM | Refused: `unsupported_media` |
| Same, through the app | MP4 | Empty text |
| Same clip, 2.4 s, clean MP4 | MP4 | Empty text |
| [ASL BOOK.ogv](https://commons.wikimedia.org/wiki/File:ASL_BOOK.ogv) (Richard Goodrow, CC BY 3.0), 14 s | MP4 | "Book. Every day, my daughter and I read a book." (0.985) |
| Hello1 signed twice, 5.8 s | MP4 | "Hello!" (0.992) |

So the recorder uses MP4 and practice asks for the sign twice in 6 s. Browsers that can only record WebM (Firefox) get a clear message.

## The film

`film/` makes the 2:39 demo film from the live site. `capture.mjs` records the real app with Playwright (Chrome's test camera plays a CC-licensed Wikimedia Commons clip, credited on screen and never shown as a family member), `film.html` and `film.js` lay out the captioned scenes, `music.py` synthesises the score, and `build.sh` renders, mixes and writes an upload copy plus an `.srt` caption track to `film/out/` (not committed). There is no voiceover: every sentence is a burned-in caption.

## Run it

```bash
npm ci
npm test              # unit tests (vitest)
npx playwright install chromium
npm run test:e2e      # e2e with a fake camera, against wrangler pages dev
npm run build && npx wrangler pages dev dist --port 8788
```

Without a key, the demo adapter answers. To go live, set the secret on the Pages project (never commit it):

```bash
npx wrangler pages secret put SIGN_SPEAK_API_KEY --project-name our-words
```

## Licence

MIT. Fonts: Fraunces and Caveat (SIL Open Font License), self-hosted via Fontsource.
