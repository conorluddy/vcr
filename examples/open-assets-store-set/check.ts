import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import sharp, { type OverlayOptions } from "sharp";
import { cli, differing, executablePath, files, fixedTime, header, here, mark, out, ownRender, picture, pkg, rgb, started } from "./lib.js";
import { probeFacts } from "./probes.js";

const project = join(out, "project");

/** Where headline ink starts and ends, as gaps from the left and right edges. */
async function inkGaps(file: string) {
  const { data, info } = await rgb(file);
  let min = info.width, max = 0;
  for (let y = 0; y < Math.floor(info.height * 0.14); y++) {
    for (let x = 0; x < info.width; x++) {
      if ((data[(y * info.width + x) * 3] ?? 0) > 200) {
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
  }
  return { left: min, right: info.width - 1 - max };
}

async function main() {
  // Build the project: committed templates plus fonts from npm and one generated picture.
  cpSync(join(here, "project"), project, { recursive: true });
  const assets = join(project, "assets");
  mkdirSync(assets);
  for (const weight of [400, 700]) {
    copyFileSync(join(here, `node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff2`), join(assets, `inter-${weight}.woff2`));
    copyFileSync(join(here, `node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-${weight}-normal.woff2`), join(assets, `arabic-${weight}.woff2`));
  }
  await picture(join(assets, "app.png"), "#0d9488");
  const again = join(out, "again");
  cpSync(project, again, { recursive: true });
  utimesSync(join(again, "templates/01-hero.html"), fixedTime, fixedTime);

  const config = JSON.parse(readFileSync(join(project, "assets.json"), "utf8")) as {
    collections: { id: string; sourceSize: { width: number; height: number }; templates: { src: string; name: string }[]; export: { name: string; size: { width: number; height: number } }[] }[];
  };
  const strings = (JSON.parse(readFileSync(join(project, "localizations.json"), "utf8")) as { strings: Record<string, { localizations: Record<string, { value: string }> }> }).strings;
  // Digit grouping per locale, typed by hand.
  const grouped: Record<string, string> = { en: "12,500", de: "12.500", ar: "12,500" };
  const locales = ["en", "de", "ar"];

  /** The template with one locale's strings written into its source, without the tool. */
  const filled = (src: string, locale: string) =>
    readFileSync(join(project, src), "utf8")
      .replace("<html>", `<html lang="${locale}">`)
      .replace(/>\{\{(\w+)\}\}/g, (_, key: string) => {
        const text = (strings[key]?.localizations[locale]?.value ?? `NO ${key}`).replace("{{n:12500}}", grouped[locale] ?? "");
        return `${locale === "ar" ? ' dir="rtl"' : ""}>${text}`;
      });

  const wanted = config.collections.flatMap((c) =>
    locales.flatMap((locale) =>
      c.templates.flatMap((t) =>
        c.export.map((e) => ({
          c, t, e, locale, w: e.size.width, h: e.size.height,
          scale: Math.max(e.size.width / c.sourceSize.width, e.size.height / c.sourceSize.height),
          file: c.templates.length === 1 ? `${c.id}/${locale}/${e.name}.png` : `${c.id}/${locale}/${e.name}/${t.name}.png`,
        })),
      ),
    ),
  );

  const first = cli(project, "render", ".");
  mark(`render: exit ${first.code}\n${first.stdout}${first.stderr}`);
  const second = cli(again, "render", ".");
  mark(`second render: exit ${second.code}`);

  const exportsDir = join(project, "exports");
  const got = files(exportsDir);
  const heads = new Map(got.map((f) => [f, header(join(exportsDir, f))]));
  const checks: Record<string, boolean> = {};
  checks.sizes_exact = JSON.stringify(got) === JSON.stringify(wanted.map((x) => x.file).sort()) && wanted.every((x) => heads.get(x.file)?.width === x.w && heads.get(x.file)?.height === x.h);
  checks.no_alpha = [...heads.values()].every((h) => h.colourType === 2);
  checks.repeat_identical = got.every((f) => existsSync(join(again, "exports", f)) && readFileSync(join(exportsDir, f)).equals(readFileSync(join(again, "exports", f))));

  const browser = await chromium.launch({ executablePath });
  const context = await browser.newContext();
  const page = await context.newPage();
  const templates = join(project, "templates");
  const measured: Record<string, unknown> = { chromium: browser.version(), node: process.version };

  let worst = 0;
  let overflowing = 0;
  let cropped = 0;
  for (const x of wanted) {
    const mine = await ownRender(page, templates, filled(x.t.src, x.locale), x.w, x.h, x.scale);
    overflowing += await page.evaluate(() => Array.from(document.querySelectorAll("h1,p,span,footer")).filter((e) => e.scrollWidth > e.clientWidth && e.clientWidth > 0).length);
    const png = join(exportsDir, x.file);
    const share = await differing(png, mine);
    if (share > 0) console.log(`differs ${x.file}: ${share}`);
    worst = Math.max(worst, share);
    const last = await sharp(png).extract({ left: 0, top: x.h - 1, width: x.w, height: 1 }).removeAlpha().raw().toBuffer();
    if (!(last[0] === 0x0d && last[1] === 0x94 && last[2] === 0x88)) cropped++;
  }
  checks.pixels_equal_own_render = worst === 0;
  checks.nothing_cropped = cropped === 0;
  measured.worst_share_differing = worst;
  mark("own renders compared");

  // Wrong input: German strings against the English PNG.
  const hero = wanted.find((x) => x.locale === "en" && x.t.name === "01-hero" && x.e.name === "iphone-6.9");
  if (!hero) throw new Error("no hero output");
  const wrong = await differing(join(exportsDir, hero.file), await ownRender(page, templates, filled(hero.t.src, "de"), hero.w, hero.h, hero.scale));
  measured.wrong_locale_share = wrong;

  const near: number[] = [];
  for (const x of wanted.filter((y) => (y.e.name === "iphone-6.9" && y.t.name === "01-hero") || y.c.id === "feature")) {
    const scaled = await browser.newContext({ deviceScaleFactor: x.scale });
    const mine = await ownRender(await scaled.newPage(), templates, filled(x.t.src, x.locale), x.c.sourceSize.width, x.c.sourceSize.height, 1);
    near.push(await differing(join(exportsDir, x.file), mine, 32));
    await scaled.close();
  }
  checks.pixels_near_device_scale_render = near.length === 6 && Math.max(...near) <= 0.01;
  measured.device_scale_shares = near;

  const sideRight: boolean[] = [];
  const fontMatters: boolean[] = [];
  for (const locale of locales) {
    const gaps = await inkGaps(join(exportsDir, `phone/${locale}/iphone-6.9/01-hero.png`));
    measured[`headline_gaps_${locale}`] = gaps;
    sideRight.push(gaps.right < gaps.left);
    const bare = filled("templates/03-feature.html", locale).replace("styles.css", "bare.css");
    writeFileSync(join(templates, "bare.css"), readFileSync(join(templates, "styles.css"), "utf8").replace(/^@font-face.*$/gm, ""));
    fontMatters.push((await differing(join(exportsDir, `feature/${locale}/feature-graphic.png`), await ownRender(page, templates, bare, 1024, 500, 1))) > 0);
  }
  checks.arabic_right_aligned = JSON.stringify(sideRight) === "[false,false,true]";
  checks.fonts_loaded = fontMatters.every(Boolean) && checks.pixels_equal_own_render;
  mark("alignment and fonts");

  // assets.lock: one change at a time in the second copy, judged by the exit code and the outputs `check` names.
  const flagged = () => {
    const r = cli(again, "check", ".", "--json");
    const names = (JSON.parse(r.stdout) as { problems: { path: string }[] }).problems.map((p) => p.path.replace("exports/", "")).sort();
    return { code: r.code, names };
  };
  const change = (path: string, edit: (b: Buffer) => Buffer) => {
    const abs = resolve(again, path);
    const before = readFileSync(abs);
    writeFileSync(abs, edit(before));
    const r = flagged();
    writeFileSync(abs, before);
    return r;
  };
  const text = (from: string, to: string) => (b: Buffer) => {
    if (!b.includes(from)) throw new Error(`"${from}" not found`);
    return Buffer.from(b.toString("utf8").replace(from, to));
  };
  const other = join(out, "other.png");
  await picture(other, "#dc2626");
  const heroes = wanted.filter((x) => x.t.name === "01-hero").map((x) => x.file).sort();
  const same = (r: { code: number | null; names: string[] }, names: string[]) => r.code === (names.length > 0 ? 1 : 0) && JSON.stringify(r.names) === JSON.stringify(names);
  checks.lock_clean_when_unchanged = same(flagged(), []);
  checks.lock_notices_template = same(change("templates/01-hero.html", text('class="shot"', 'class="shot" id="s"')), heroes);
  checks.lock_notices_image = same(change("assets/app.png", () => readFileSync(other)), heroes);
  checks.lock_notices_font = same(change("assets/arabic-700.woff2", () => readFileSync(join(assets, "arabic-400.woff2"))), wanted.map((x) => x.file).sort());
  checks.lock_notices_translation = same(change("localizations.json", text("Loslegen!", "Weiter!")), wanted.filter((x) => x.locale === "de" && x.t.name !== "02-list").map((x) => x.file).sort());
  checks.lock_ignores_unused_string = same(change("localizations.json", text("Not on any template", "Changed")), []);
  mark("lock probes");

  const facts = await probeFacts(page, out, again, assets, other);
  mark("faults");
  await browser.close();

  // Contact sheet.
  const cells: OverlayOptions[] = [];
  let left = 10;
  for (const column of ["iphone-6.9/01-hero", "iphone-6.9/02-list", "play-phone/01-hero", "play-phone/02-list", "ipad-13", "feature-graphic"]) {
    let width = 0;
    for (const [i, locale] of locales.entries()) {
      const x = wanted.find((p) => p.locale === locale && p.file.includes(column));
      if (!x) throw new Error(column);
      const cell = await sharp(join(exportsDir, x.file)).resize({ height: column === "feature-graphic" ? 190 : 420 }).png().toBuffer({ resolveWithObject: true });
      cells.push({ input: cell.data, left, top: 10 + i * 430 });
      width = cell.info.width;
    }
    left += width + 10;
  }
  await sharp({ create: { width: left, height: 1300, channels: 3, background: "#9ca3af" } }).composite(cells).png().toFile(join(out, "sheet.png"));

  const version = (JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")) as { version: string }).version;
  const result = {
    version,
    outputs: got.length,
    checks,
    wrong_locale_is_caught: wrong > 0,
    own_boxes_overflowing: overflowing,
    ...facts,
  };
  writeFileSync(join(out, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  writeFileSync(join(out, "measured.json"), `${JSON.stringify({ ...measured, seconds: (Date.now() - started) / 1000 }, null, 2)}\n`);
  mark("done");
}

await main();
