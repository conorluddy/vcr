import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";

// The round loop from PRD-0002 §3, with this spec playing the agent through the real CLI:
// brief → round 1 rendered and ready → the person marks, rates and sends → feedback → round 2 → the person sees it.

const SESSION = "e2e-poster";
const CANVAS = { widthPx: 320, heightPx: 200 };

test("an agent and a person take a session through two rounds", async ({ page }) => {
  const pageErrors = collectPageErrors(page);
  const agent = scriptedAgent();
  let studioUrl = "";

  await test.step("the agent creates the session from a brief and opens the studio", () => {
    const briefPath = join(agent.workspace, "brief.json");
    writeFileSync(
      briefPath,
      JSON.stringify({
        title: "Winter poster",
        direction: "Quiet, technical, confident.",
        required_copy: ["Build context, not prompts."],
        canvas: { width_px: CANVAS.widthPx, height_px: CANVAS.heightPx },
        max_variants: 4,
      }),
    );
    const opened = agent.run<{ url: string }>(
      "studio",
      "--session",
      SESSION,
      "--input",
      briefPath,
      "--print-url",
      "--port",
      agent.port,
    );
    studioUrl = opened.url;
    expect(studioUrl).toContain(`?session=${SESSION}`);
  });

  await test.step("the person waits for round 1 while the agent starts it", async () => {
    await page.goto(studioUrl);
    await expect(page.getByText(/preparing the first round/)).toBeVisible();
    agent.renderRound({ variantCount: 3, respondsTo: [], colour: [40, 60, 200] });
    agent.run(
      "studio",
      "round",
      "ready",
      "--session",
      SESSION,
      "--summary",
      "Three layouts to find the structure.",
    );
    await expect(page.getByRole("button", { name: /^Open V-/ })).toHaveCount(3);
    await expect(page.getByText("Three layouts to find the structure.")).toBeVisible();
  });

  await test.step("mark V-02 with a positive typography judgment", async () => {
    await page.getByRole("button", { name: "Open V-02" }).click();
    await markRegionAndRate(page, {
      category: "Typography",
      stars: 4,
      from: [0.1, 0.1],
      to: [0.6, 0.4],
      // Typed, then the popover closed with Done rather than SAVE NOTE: the note must still be kept.
      unsavedNote: "Kerning feels loose.",
    });
    await expect(page.getByRole("status").filter({ hasText: "SAVED" })).toBeVisible();
  });

  await test.step("send round 1 to the agent from Inspect with a note", async () => {
    await page.getByRole("button", { name: "Send to agent" }).click();
    await expect(page.getByText("01 MARKS · 01 JUDGMENTS")).toBeVisible();
    await page.getByRole("textbox", { name: /Note on the whole round/ }).fill("Bigger headline.");
    await page.getByRole("button", { name: "Send to agent" }).click();
    await expect(page.getByText(/R1 is with the agent/)).toBeVisible();
  });

  let judgmentIds: string[] = [];
  await test.step("the agent reads the person's feedback", () => {
    const feedback = agent.run<{
      round: number;
      person_note: string | null;
      judgments: {
        locked: boolean;
        regions: { variant_id: string }[];
        judgments: { id: string; rating: number; note: string | null; category: { name: string } | null }[];
      };
    }>("studio", "feedback", "--session", SESSION, "--wait", "--timeout", "30");
    expect(feedback).toMatchObject({
      round: 1,
      person_note: "Bigger headline.",
      judgments: { locked: true },
    });
    expect(feedback.judgments.regions.map((region) => region.variant_id)).toEqual(["v02"]);
    expect(feedback.judgments.judgments).toEqual([
      expect.objectContaining({
        rating: 4,
        note: "Kerning feels loose.",
        category: expect.objectContaining({ name: "Typography" }),
      }),
    ]);
    judgmentIds = feedback.judgments.judgments.map((judgment) => judgment.id);
  });

  await test.step("round 2, made from that judgment, appears for the person", async () => {
    agent.renderRound({ variantCount: 2, respondsTo: judgmentIds, colour: [200, 80, 40] });
    agent.run(
      "studio",
      "round",
      "ready",
      "--session",
      SESSION,
      "--summary",
      "Heavier headline on the split layout.",
    );
    await page.getByRole("link", { name: "Open R2 →" }).click();
    await expect(page.getByRole("button", { name: /^Open V-/ })).toHaveCount(2);
    await expect(page.getByText("Heavier headline on the split layout.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send to agent" })).toBeVisible();
  });

  await test.step("history lists both rounds and what round 2 acted on", async () => {
    await page.getByRole("link", { name: /HISTORY/ }).click();
    await expect(page.getByText(/JUDGMENTS ACTED ON · 01/)).toBeVisible();
  });

  expect(pageErrors).toEqual([]);
});

// === HELPERS ===

/** The agent's side: CLI commands in the test workspace, and PNG variants written into the open round. */
function scriptedAgent() {
  const workspace = requiredEnvironment("STUDIO_E2E_WORKSPACE");
  const port = requiredEnvironment("STUDIO_E2E_PORT");
  const harnessRoot = resolve(import.meta.dirname, "../../..");
  const run = <T = unknown>(...args: string[]): T => {
    const output = execFileSync(
      process.execPath,
      [
        join(harnessRoot, "node_modules/tsx/dist/cli.mjs"),
        join(harnessRoot, "packages/cli/src/index.ts"),
        ...args,
        "--json",
      ],
      { cwd: workspace, encoding: "utf8", env: { ...process.env, VCR_WORKSPACE: workspace } },
    );
    return JSON.parse(output) as T;
  };
  return {
    workspace,
    port,
    run,
    renderRound({
      variantCount,
      respondsTo,
      colour,
    }: {
      variantCount: number;
      respondsTo: string[];
      colour: [number, number, number];
    }) {
      const opened = run<{ variants_path: string }>("studio", "round", "new", "--session", SESSION);
      for (let number = 1; number <= variantCount; number += 1) {
        const id = `v${String(number).padStart(2, "0")}`;
        const shade = colour.map((channel) => Math.min(255, channel + number * 20)) as [
          number,
          number,
          number,
        ];
        writeFileSync(
          join(opened.variants_path, `${id}.png`),
          solidPng(CANVAS.widthPx, CANVAS.heightPx, shade),
        );
        writeFileSync(
          join(opened.variants_path, `${id}.json`),
          JSON.stringify({
            schema_version: "1.0.0",
            id,
            number,
            image: `variants/${id}.png`,
            tool: "svg",
            settings: { shade },
            seed: number,
            responds_to: respondsTo,
            created_at: new Date().toISOString(),
          }),
        );
      }
    },
  };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set; run through playwright.config.ts.`);
  }
  return value;
}

/** A valid RGB PNG of one colour: signature, IHDR, one zlib IDAT of filter-0 rows, IEND. */
function solidPng(widthPx: number, heightPx: number, [red, green, blue]: [number, number, number]): Buffer {
  const row = Buffer.alloc(1 + widthPx * 3);
  for (let x = 0; x < widthPx; x += 1) {
    row.set([red, green, blue], 1 + x * 3);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(widthPx, 0);
  header.writeUInt32BE(heightPx, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: heightPx }, () => row)))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function markRegionAndRate(
  page: Page,
  options: {
    category: string;
    stars: number;
    from: [number, number];
    to: [number, number];
    unsavedNote?: string;
  },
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
  if (options.unsavedNote) {
    await popover.getByRole("button", { name: `Add note on ${options.category}` }).click();
    await popover.getByRole("textbox", { name: `Note on ${options.category}` }).fill(options.unsavedNote);
  }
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
