import { expect, type Page, test } from "@playwright/test";

// The first-use loop from PRD-0001: brief → sheet → mark two designs → new round from both marks → export → reload.

test("a person can brief, mark two designs, generate a second round from both and export a choice", async ({
  page,
}) => {
  const pageErrors = collectPageErrors(page);
  let secondRoundSheetUrl = "";

  await test.step("brief a 10-design batch", async () => {
    await page.goto("/new");
    await page.getByRole("textbox", { name: "Workspace name" }).fill("Winter poster");
    await page.getByRole("textbox", { name: "Design direction" }).fill("Quiet, technical, confident.");
    await page.getByRole("button", { name: "+ ADD LINE" }).click();
    await page.getByRole("button", { name: "+ ADD LINE" }).click();
    await page.getByRole("textbox", { name: "Copy line 1" }).fill("Build context, not prompts.");
    await page.getByRole("textbox", { name: "Copy line 2" }).fill("Available this winter");
    await page
      .getByRole("group", { name: "Variants per round" })
      .getByRole("button", { name: "10", exact: true })
      .click();
    await page.getByRole("button", { name: "GENERATE 10" }).dblclick();
  });

  await test.step("the sheet fills all ten tiles", async () => {
    await expect(page).toHaveURL(/\/w\/[^/]+\/r\/[^/]+$/);
    await expect(page.getByText("■ 10 DONE")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /^Open V-/ })).toHaveCount(10);
  });

  await test.step("mark V-03 with a positive typography judgment", async () => {
    await page.getByRole("button", { name: "Open V-03" }).click();
    await markRegionAndRate(page, { category: "Typography", stars: 4, from: [0.1, 0.1], to: [0.6, 0.3] });
  });

  await test.step("mark V-04 with a negative colour judgment", async () => {
    await page.getByRole("button", { name: "Next ›" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "V-04" })).toBeVisible();
    await markRegionAndRate(page, { category: "Colour", stars: 2, from: [0.2, 0.6], to: [0.8, 0.9] });
  });

  await test.step("select both judgments in marked details", async () => {
    await page.getByRole("link", { name: /SHEET · R1/ }).click();
    await page.getByRole("link", { name: /MARKED DETAILS/ }).click();
    await expect(page.getByText("02 REGIONS · 02 JUDGMENTS")).toBeVisible();
    await page.getByRole("checkbox", { name: /Send Typography judgment/ }).check();
    await page.getByRole("checkbox", { name: /Send Colour judgment/ }).check();
    await page.getByRole("button", { name: "New round with 2" }).click();
  });

  await test.step("generate R2 from both marks", async () => {
    await expect(page.getByText("2 OF 2 INCLUDED")).toBeVisible();
    await expect(page.getByText("+ DRAW ON")).toBeVisible();
    await expect(page.getByText("− AVOID")).toBeVisible();
    await page.getByRole("textbox", { name: "Direction" }).fill("Push the type larger.");
    await page.getByRole("button", { name: "Generate 10" }).dblclick();
    await expect(page.getByRole("link", { name: /R2 · HISTORY/ })).toBeVisible();
    await expect(page.getByText("■ 10 DONE")).toBeVisible({ timeout: 30_000 });
    secondRoundSheetUrl = page.url();
  });

  await test.step("history places R2 under R1 and records both sources", async () => {
    await page.getByRole("link", { name: /HISTORY/ }).click();
    await expect(page.getByRole("button", { name: /^R2 .*FROM R1/ })).toBeVisible();
    const summary = page.getByRole("region", { name: "R2 input summary" });
    await expect(summary.getByText("Push the type larger.")).toBeVisible();
    await expect(summary.getByRole("link", { name: "Inspect V-03 in R1" })).toBeVisible();
    await expect(summary.getByRole("link", { name: "Inspect V-04 in R1" })).toBeVisible();
    await page.goBack();
  });

  await test.step("export V-01 of R2 as a PNG at the brief's size", async () => {
    await page.getByRole("button", { name: "Open V-01" }).click();
    await page.getByRole("button", { name: "Export" }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download PNG" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("Winter-poster-R2-V-01.png");
    const pngBytes = await readDownload(download);
    expect(readPngSize(pngBytes)).toEqual({ widthPx: 1080, heightPx: 1350 });
  });

  await test.step("after a reload, R2 still has exactly ten designs and nothing more was generated", async () => {
    await page.goto(secondRoundSheetUrl);
    await page.reload();
    await expect(page.getByText("■ 10 DONE")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /^Open V-/ })).toHaveCount(10);
    expect(await countStoredVariants(page)).toBe(20);
  });

  expect(pageErrors).toEqual([]);
});

// === HELPERS ===

async function markRegionAndRate(
  page: Page,
  options: { category: string; stars: number; from: [number, number]; to: [number, number] },
): Promise<void> {
  const marking = page.getByRole("button", { name: "◆ Marking" });
  if ((await marking.getAttribute("aria-pressed")) !== "true") {
    await marking.click();
  }
  const artwork = page.getByRole("main").getByRole("img").first();
  const box = await artwork.boundingBox();
  if (!box) {
    throw new Error("The artwork has no bounding box; is it on screen?");
  }
  await page.mouse.move(box.x + box.width * options.from[0], box.y + box.height * options.from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * options.to[0], box.y + box.height * options.to[1], { steps: 8 });
  await page.mouse.up();
  const popover = page.getByRole("dialog");
  const stars = popover.getByRole("group", { name: new RegExp(`^${options.category}`) });
  // The radio is visually hidden; its star label is what a person clicks.
  await stars
    .getByRole("radio", { name: new RegExp(`^${options.stars} of 5`) })
    .locator("..")
    .click();
  await expect(
    popover.getByRole("group", { name: new RegExp(`^${options.category}: ${options.stars} of 5`) }),
  ).toBeVisible();
  await popover.getByRole("button", { name: "Done" }).click();
  await expect(popover).toBeHidden();
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
}

async function readDownload(download: {
  createReadStream(): Promise<NodeJS.ReadableStream>;
}): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  return Buffer.concat(chunks);
}

/** Width and height from a PNG's IHDR chunk, which always follows the 8-byte signature. */
function readPngSize(pngBytes: Buffer): { widthPx: number; heightPx: number } {
  expect(pngBytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { widthPx: pngBytes.readUInt32BE(16), heightPx: pngBytes.readUInt32BE(20) };
}

async function countStoredVariants(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const opening = indexedDB.open("vcr-studio");
    const database = await new Promise<IDBDatabase>((resolve) => {
      opening.onsuccess = () => resolve(opening.result);
    });
    return new Promise<number>((resolve) => {
      const counting = database.transaction("variants").objectStore("variants").count();
      counting.onsuccess = () => resolve(counting.result);
    });
  });
}
