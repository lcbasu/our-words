import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function openPatels(page: Page) {
  await page.goto("/");
  await page.getByTestId("sample").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("the Patel family");
}

test("status reports the demo adapter locally", async ({ request }) => {
  const res = await request.get("/api/status");
  expect(await res.json()).toMatchObject({ adapter: "demo", storesVideo: false });
});

test("onboarding: the sample family opens with Oreo taped up and tonight's three words", async ({ page }) => {
  await openPatels(page);
  const first = page.getByTestId("card").first();
  await expect(first).toContainText('"Oreo"');
  await expect(first).toContainText("name sign · recorded by Aanya, 7");
  await expect(first).toContainText("placeholder");
  await expect(page.getByText("Tonight: 3 words from Aanya's day")).toBeVisible();
  await expect(page.getByTestId("mode")).toContainText("Demo mode");
});

test("onboarding: a new family starts with the child's own name sign", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("own").click();
  await page.getByLabel("Family name").fill("Okafor");
  await page.getByLabel("Your Deaf child's first name").fill("Zara");
  await page.getByRole("button", { name: "Start, with their name sign" }).click();
  await expect(page.getByLabel("The word")).toHaveValue("Zara");
  await expect(page.getByLabel("A name sign")).toBeChecked();
  await expect(page.getByText("are given, not made up")).toBeVisible();
});

test("adding a card: a name sign must be recorded, then it joins the book", async ({ page }) => {
  await openPatels(page);
  await page.getByRole("link", { name: "Add a word", exact: true }).click();
  await page.getByLabel("The word").fill("Grandpa Dev");
  await page.getByLabel("A name sign").check();
  // No avatar option is offered for a name sign.
  await expect(page.getByText("Use the Sign-Speak avatar")).toHaveCount(0);
  await page.getByRole("button", { name: "Add to our book" }).click();
  await expect(page.getByRole("alert")).toContainText("Record the sign first");

  await page.getByTestId("record").click();
  await expect(page.getByText("Aanya's take")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("A note (optional)").fill("Dad's dad, in Leicester");
  await page.getByRole("button", { name: "Add to our book" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText('"Grandpa Dev"');
  await expect(page.getByText("name sign · recorded by Aanya, 7")).toBeVisible();
  await page.getByRole("button", { name: "Slow" }).click();
  await expect(page.getByRole("button", { name: "Normal speed" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator("video").evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(0.5);
  await page.getByRole("link", { name: "Back to the book" }).click();
  await expect(page.getByTestId("card").filter({ hasText: "Grandpa Dev" })).toBeVisible();
});

test("practice: three words with the fake camera, honest feedback, then the reference", async ({ page }) => {
  await openPatels(page);
  await page.getByTestId("practise").click();
  await expect(page.getByTestId("demo-note")).toBeVisible();

  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    const word = (await page.getByTestId("target").textContent())!.trim();
    seen.push(word);
    await page.getByTestId("ready").click();
    const result = page.getByTestId("result");
    await expect(result).toBeVisible({ timeout: 20_000 });
    if (word === "milk") {
      // The demo's canned first reading is a near-miss, so the honest path is shown.
      await expect(result).toContainText("Iris read: more. Not quite.");
      await page.getByTestId("again").click();
      await expect(page.getByTestId("result")).toContainText("Iris read: milk. That's it.", { timeout: 20_000 });
    } else {
      await expect(result).toContainText("That's it.");
    }
    await expect(page.getByText(/Here's how (Aanya|the avatar) signs it/)).toBeVisible();
    if (i < 2) await page.getByTestId("next").click();
  }
  expect(seen.sort()).toEqual(["bath time", "milk", "too loud?"]);
  await expect(page.getByText(/Tonight you practised/)).toBeVisible();
  await page.getByTestId("finish").click();
  await expect(page.getByTestId("card").filter({ hasText: "milk" })).toContainText("you've practised it 3 times");
});

test("name signs are never graded by Iris; they get a mirror instead", async ({ page }) => {
  await openPatels(page);
  await page.getByTestId("card").filter({ hasText: "Nani" }).click();
  await expect(page.getByText("Iris never grades it")).toBeVisible();
  await expect(page.getByRole("link", { name: /Practise this word with Iris/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Copy it in the mirror" }).click();
  await expect(page.getByText("nothing is recorded or sent")).toBeVisible();
});

test("export and import the family book as a file", async ({ page }) => {
  await openPatels(page);
  await page.getByRole("link", { name: "About, privacy and your file" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^our-words-patel-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const file = JSON.parse(await readFile(path, "utf8"));
  expect(file.format).toBe("our-words.family-book");
  expect(file.cards).toHaveLength(12);

  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Remove everything" }).click();
  await expect(page.getByTestId("sample")).toBeVisible();

  await page.goto("/#/about");
  await page.getByTestId("import").setInputFiles(path);
  await expect(page.getByRole("status").filter({ hasText: "Opened the Patel family book" })).toBeVisible();
  await page.goto("/#/");
  await expect(page.getByTestId("card")).toHaveCount(12);
});

test("keyboard: skip link and visible focus", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard check runs on desktop");
  await openPatels(page);
  await page.reload();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the page" })).toBeFocused();
  const outline = await page.getByRole("link", { name: "Skip to the page" }).evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe("solid");
});
