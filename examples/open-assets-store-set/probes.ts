import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { cli, differing, fixedTime, header, ownRender } from "./lib.js";

const W = 400, H = 300;
const css = "html,body{margin:0}body{width:400px;height:300px;background:#fff;color:#111;font:700 24px 'Inter','Noto Sans Arabic'}";
const face = "@font-face{font-family:'Inter';font-weight:700;src:url('../assets/inter-700.woff2')}@font-face{font-family:'Noto Sans Arabic';font-weight:700;src:url('../assets/arabic-700.woff2')}";
const wrap = (body: string, extra = "", fonts = face) => `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}${css}${extra}</style></head><body>${body}</body></html>`;

/** One fault per template. `shows` is the page the fault should leave behind if nothing stops it. */
const faults: Record<string, { html: string; shows: string }> = {
  missing_translation: { html: wrap("<b>{{only_en}}</b>"), shows: wrap("<b>English only</b>") },
  misspelt_placeholder: { html: wrap("<b>{{titel}}</b>"), shows: wrap("<b>{{titel}}</b>") },
  placeholder_in_attribute: { html: wrap('<input value="{{title}}">'), shows: wrap('<input value="{{title}}">') },
  text_overflow: {
    html: wrap('<div class="box"><b>{{long}}</b></div>', ".box{width:120px;height:40px;overflow:hidden;white-space:nowrap}"),
    shows: wrap('<div class="box"><b>Donaudampfschifffahrt</b></div>', ".box{width:120px;height:40px;overflow:hidden;white-space:nowrap}"),
  },
  missing_image: { html: wrap('<b>{{title}}</b><img src="../assets/nope.png" width="100" height="80">'), shows: wrap('<b>Titel</b><img src="../assets/nope.png" width="100" height="80">') },
  missing_font: { html: wrap("<b>{{title}}</b>", "", face.replace("inter-700", "nope")), shows: wrap("<b>Titel</b>", "", "") },
};
const long = { localizations: { en: { value: "Boat" }, de: { value: "Donaudampfschifffahrt" } } };
const strings = { title: { localizations: { en: { value: "Title" }, de: { value: "Titel" } } }, only_en: { localizations: { en: { value: "English only" } } }, long };

/** What the CLI says and does when something is wrong. `again` is a rendered copy of the good project. */
export async function probeFacts(page: Page, out: string, again: string, assets: string, other: string) {
  const dir = join(out, "faults");
  mkdirSync(join(dir, "templates"), { recursive: true });
  cpSync(assets, join(dir, "assets"), { recursive: true });
  const templates = join(dir, "templates");
  for (const [name, f] of Object.entries(faults)) writeFileSync(join(templates, `${name}.html`), f.html);
  writeFileSync(join(templates, "fixed_height.html"), wrap('<div style="height:260px">Top</div><div style="height:40px;background:#0d9488"></div>'));
  writeFileSync(join(templates, "clear_corner.html"), wrap("", "body{background:none}"));
  writeFileSync(join(templates, "routes_srcset.html"), wrap('<img srcset="../assets/a.png 1x" width="100">'));
  writeFileSync(join(templates, "routes_script.html"), wrap('<img id="i" width="100"><script>document.getElementById("i").setAttribute("src", "../assets/b.png")</script>'));
  writeFileSync(join(templates, "routes_unquoted.html"), wrap("<img src=../assets/c.png width=100>"));
  writeFileSync(join(templates, "routes_declared.html"), wrap('<img srcset="../assets/d.png 1x" width="100">'));
  for (const f of ["a", "b", "c", "d"]) copyFileSync(join(assets, "app.png"), join(dir, `assets/${f}.png`));
  const source = { width: W, height: H };
  const t = (name: string) => ({ src: `templates/${name}.html`, name });
  const one = [{ name: "s", size: source }];
  writeFileSync(join(dir, "localizations.json"), JSON.stringify({ sourceLanguage: "en", strings }));
  writeFileSync(join(dir, "assets.json"), JSON.stringify({
    name: "Faults",
    collections: [
      { id: "text", sourceSize: source, localizations: "localizations.json", locales: ["de", "fr"], templates: Object.keys(faults).map(t), export: one },
      { id: "shape", sourceSize: source, templates: [t("fixed_height"), t("clear_corner")], export: [{ name: "wide", size: { width: 800, height: 400 } }] },
      { id: "routes", sourceSize: source, templates: [t("routes_srcset"), t("routes_script"), t("routes_unquoted")], export: one },
      { id: "declared", sourceSize: source, inputs: ["assets/d.png"], templates: [t("routes_declared")], export: one },
    ],
  }));

  const render = cli(dir, "render", ".");
  console.log(render.stdout, render.stderr);
  const validate = cli(dir, "validate", ".");
  const doctor = cli(dir, "doctor", ".", "--json");
  const check = cli(dir, "check", ".", "--require-outputs");
  console.log(validate.stdout, doctor.stdout, check.stdout, check.stderr);
  const bad = validate.stdout.split("\n").filter((l) => l.includes("\u2717"));
  const notes = (JSON.parse(doctor.stdout) as { checks: { status: string; message: string }[] }).checks.filter((c) => c.status !== "ok").map((c) => c.message);
  const named: Record<string, unknown> = {};
  for (const [name, f] of Object.entries(faults)) {
    const mine = await ownRender(page, templates, f.shows.replace("<html>", '<html lang="de">'), W, H, 1);
    named[name] = {
      picture_shows_the_fault: (await differing(join(dir, `exports/text/de/s/${name}.png`), mine)) === 0,
      named_by_validate: bad.some((l) => l.includes(name)),
      named_by_doctor: notes.some((l) => l.includes(name)),
    };
  }

  const wide = join(dir, "exports/shape/wide");
  const last = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    if (!g) throw new Error("no canvas");
    g.drawImage(img, 0, 0);
    return Array.from(g.getImageData(5, img.height - 1, 1, 1).data);
  }, readFileSync(join(wide, "fixed_height.png")).toString("base64"));

  // Changes the lock should see but may not.
  const misses: Record<string, boolean> = {};
  for (const [name, file, id] of [["srcset", "a", "routes_srcset"], ["set_by_script", "b", "routes_script"], ["unquoted_src", "c", "routes_unquoted"], ["srcset_listed_in_inputs", "d", "routes_declared"]] as const) {
    copyFileSync(other, join(dir, `assets/${file}.png`));
    const r = JSON.parse(cli(dir, "check", ".", "--json").stdout) as { problems: { path: string }[] };
    misses[name] = !r.problems.some((p) => p.path.includes(id) || (id === "routes_declared" && p.path.includes("declared/")));
    copyFileSync(join(assets, "app.png"), join(dir, `assets/${file}.png`));
  }

  // The same edit with the file's old size and time: `render` trusts them, `check` reads the file.
  const page1 = join(again, "templates/01-hero.html");
  const before = readFileSync(page1, "utf8");
  writeFileSync(page1, before.replace('class="shot"', 'class="shoe"'));
  utimesSync(page1, fixedTime, fixedTime);
  const wouldRender = () => (JSON.parse(cli(again, "render", ".", "--dry-run", "--json").stdout) as { wouldRender: number }).wouldRender;
  const oldTime = { render_would_redo: wouldRender(), check_exit: cli(again, "check", ".").code };
  writeFileSync(page1, before);
  utimesSync(page1, fixedTime, fixedTime);

  // Outputs deleted, edited, or no longer asked for.
  const gone = join(again, "exports/feature/en/feature-graphic.png");
  const kept = readFileSync(gone);
  writeFileSync(gone, Buffer.concat([kept, Buffer.from("x")]));
  const editedExit = cli(again, "check", ".").code;
  writeFileSync(gone, kept);
  const config = join(again, "assets.json");
  const good = readFileSync(config, "utf8");
  writeFileSync(config, good.replaceAll('["en", "de", "ar"]', '["en", "ar"]'));
  const dropped = cli(again, "render", ".");
  const stale = {
    render_exit: dropped.code,
    german_files_still_there: existsSync(join(again, "exports/phone/de/iphone-6.9/01-hero.png")),
    check_require_outputs_exit: cli(again, "check", ".", "--require-outputs").code,
  };
  writeFileSync(config, good);

  // Misspelt filters.
  const filter = (...args: string[]) => {
    const r = cli(again, "render", ".", ...args);
    return { exit: r.code, warned: /not found|No /.test(r.stdout + r.stderr) };
  };
  return {
    faults: { render_exit: render.code, check_exit: check.code, validate_exit: validate.code, ...named },
    locale_without_strings: {
      rendered: existsSync(join(dir, "exports/text/fr")),
      mentioned_by_render: /\bfr\b/.test(render.stdout + render.stderr),
      named_by_validate: bad.some((l) => l.includes('"fr"')),
    },
    fixed_height_page_at_wider_aspect: { ...header(join(wide, "fixed_height.png")), footer_visible: last[0] === 0x0d },
    see_through_page_colour_type: header(join(wide, "clear_corner.png")).colourType,
    lock_misses: misses,
    edit_with_old_file_time: oldTime,
    lock_records_browser: /chrom/i.test(readFileSync(join(again, "assets.lock"), "utf8")),
    edited_output_check_exit: editedExit,
    dropped_locale: stale,
    misspelt_filters: {
      size: filter("--size", "iphone-7"),
      size_json: filter("--size", "iphone-7", "--json"),
      locale: filter("--locale", "fr"),
      template: filter("--template", "01-heroo"),
      collection: filter("--collection", "phones"),
    },
  };
}
