const { chromium } = require("node:module").createRequire(
  require("node:path").resolve(
    __dirname,
    "../../packages/capture/package.json",
  ),
)("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      require("node:url").pathToFileURL(
        require("node:path").join(__dirname, "index.html"),
      ).href,
    );
    await page.getByRole("button", { name: "New exploration" }).click();
    await page.getByLabel("Workspace name").fill("Review");
    await page.getByLabel("Design brief").fill("Quiet serif study");
    await page.getByLabel("Required copy").fill("Open space");
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await page.waitForSelector("#tile19:enabled");
    await page.locator("#tile19").click();
    await page.locator("#mark").click();
    await page.getByText("Mark options", { exact: true }).click();
    await page.getByLabel("Left %").fill("12");
    await page.getByLabel("Note (optional)").fill("Keep the margin");
    await page.locator("#keep").click();
    await page.waitForFunction(
      () => document.querySelector("#marks").textContent === "Marks (1)",
    );
    // Seed the record shape saved by the original prototype.
    const original = await page.evaluate(async () => {
      const mark = p.marks[0];
      delete mark.judgments;
      Object.assign(mark, { role: "spacing", note: "Keep the margin", selected: true });
      await save(p);
      return { items: round.items, box: mark.box };
    });
    await page.reload();
    await page.locator("#marks").click();
    const legacy = page.getByRole("checkbox", { name: /Unrated.*Keep the margin/ });
    assert.equal(await legacy.isChecked(), true);
    assert.deepEqual(await page.evaluate(() => ({ items: round.items, box: p.marks[0].box })), original);
    await legacy.uncheck();
    async function addFeedback(category, rating, note) {
      await page.getByRole("button", { name: "Add judgment" }).click();
      await page.getByLabel("Category").selectOption(category);
      await page.getByLabel("Rating").selectOption(rating);
      await page.getByLabel("Note (optional)").fill(note);
      await page.getByRole("button", { name: "Save judgment" }).focus();
      await page.keyboard.press("Enter");
      await page.waitForSelector("dialog", { state: "hidden" });
    }
    await addFeedback("title", "5", "Keep the letterforms");
    await page.setViewportSize({ width: 390, height: 844 });
    await addFeedback("palette", "2", "Avoid these colours");
    const colour = page.getByRole("checkbox", { name: /Colour.*Avoid these colours/ });
    assert.equal(await colour.isChecked(), false);
    await colour.focus();
    await page.keyboard.press("Space");
    await page.locator("#fromMarks").click();
    assert.equal(await page.locator("#chosen input").count(), 1);
    assert.match(await page.locator("#chosen").innerText(), /Colour.*2 ★.*Avoid these colours/);
    await page.getByLabel("Variants").selectOption("100");
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await page.waitForSelector("#tile99:enabled");
    assert.equal(await page.evaluate(() => {
      const [ref] = round.refs;
      const source = p.rounds[ref.round].items[ref.item];
      return round.refs.length === 1 && round.items.every(item => item.palette !== source.palette);
    }), true);
    await page.locator("#marks").click();
    await page.getByRole("button", { name: /Edit Colour/ }).click();
    await page.getByLabel("Rating").selectOption("");
    await page.getByLabel("Note (optional)").fill("Later assessment");
    await page.getByRole("button", { name: "Save judgment" }).click();
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.reload();
    await page.getByText("Feedback used (1)").click();
    assert.match(await page.locator("#content details").innerText(), /2 ★.*Avoid these colours/);
    await page.locator("#marks").click();
    assert.equal(await page.getByRole("checkbox", { name: /Colour.*Unrated.*Later assessment/ }).count(), 1, await page.locator("#tray").innerText());
    assert.equal(await page.getByRole("checkbox", { name: /Typography.*5 ★/ }).isChecked(), false);
    await page.locator("#closeTray").click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator("#tile99").click();
    await page.locator("#compare").click();
    await page.waitForSelector("#sourceBoard canvas");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#switch").click();
    assert.equal(await page.locator("#sourceNote").innerText(), "Avoid these colours");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.locator("#switch").click();
    const download = page.waitForEvent("download");
    await page.locator("#export").click();
    const file = await (await download).path();
    const png = require("fs").readFileSync(file);
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);
    await page.locator("#marks").click();
    await page.locator("#closeTray").click();
    await page.locator("#back").click();
    for (const size of ["10", "50"]) {
      await page.locator("#nextRound").click();
      await page.getByLabel("Variants").selectOption(size);
      await page.getByRole("button", { name: "Generate", exact: true }).click();
      await page.waitForSelector("#tile" + (size - 1) + ":enabled");
    }
    assert.deepEqual(errors, []);
    console.log(
      "Passed legacy migration, independent judgments, palette avoidance, saved feedback, batch sizes, comparison, mobile and PNG export.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
