// What d3-cloud does with awkward input. Facts that hold on any machine go to `facts`, the rest to `measured`.
import CloudLayout from "d3-cloud";
import { createRequire } from "node:module";
import { BACKENDS } from "./backends.js";
import { BOX, FAMILY, WORDS, fitCloud, makeCloud, plain, seeded, type Position, type Word } from "./layout.js";

const canvas = BACKENDS.napi;
const font = `"${FAMILY}"`;
const attempt = (run: () => unknown): string => {
  try {
    const value = run();
    return value === null ? "null" : "accepted";
  } catch (error) {
    return error instanceof Error ? `throws ${error.name}` : "throws";
  }
};
const sprite = (text: string, options: object = {}): string =>
  attempt(() => new CloudLayout().canvas(canvas).getSprite(text, { font, weight: 700, size: 40, ...options }));
const same = (a: Position[], b: Position[]): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Words of `before` that are missing from `after` or sit somewhere else. */
const moved = (before: Position[], after: Position[]): number => {
  const places = new Map(after.map((word) => [word.text, `${word.x},${word.y}`]));
  return before.filter((word) => places.get(word.text) !== `${word.x},${word.y}`).length;
};
const lay = (words: Word[], seed = 1): Position[] => plain(makeCloud(words, { canvas, random: seeded(seed) }).placed);

export function runTraps() {
  const base = lay(WORDS);
  const enlarge = (scale: number): Word[] => WORDS.map((word) => ({ ...word, size: Math.floor(word.size * scale) }));
  const snug = enlarge(1.5); // every word still fits when laid out largest first
  const larger = enlarge(1.8);

  // Growing a cloud: keep the layout and place into it, or lay everything out again.
  const live = makeCloud(WORDS, { canvas, random: seeded(1) });
  const before = plain(live.placed);
  const place = (text: string, size: number) => {
    const made = live.layout.getSprite(text, { font, weight: 700, size, padding: 2 });
    return made && live.layout.place(made);
  };
  const added = place("Storyboard", 24);
  const target = live.placed.find((word) => word.text === "Loop")!;
  live.layout.erase(target);
  const grown = place("Loop", 36);
  const kept = plain(live.placed.filter((word) => word !== target));
  const afterGrowing = [...kept, ...(added ? plain([added]) : []), ...(grown ? plain([grown]) : [])];
  const rebuilt = lay([...WORDS, { text: "Storyboard", size: 24 }]);
  const rebuiltLarge = lay([...WORDS, { text: "Storyboard", size: 100 }]);

  const shared = seeded(1);
  const firstRun = plain(makeCloud(WORDS, { canvas, random: shared }).placed);
  const secondRun = plain(makeCloud(WORDS, { canvas, random: shared }).placed);

  const twice = makeCloud(WORDS, { canvas, random: seeded(1) });
  const again = twice.placed.map((word) => twice.layout.place(twice.layout.getSprite(word.text, { font, weight: 700, size: word.size, padding: 2 })!));

  const crowded = makeCloud(larger, { canvas, random: seeded(1) });
  // Is there really no room? Try every second pixel of the box, without a search strategy.
  let roomLeft = 0;
  for (const { text } of crowded.dropped) {
    const { size } = larger.find((word) => word.text === text)!;
    const made = crowded.layout.getSprite(text, { font, weight: 700, size, padding: 2 })!;
    let hit = null;
    for (let y = -BOX[1] / 2; y < BOX[1] / 2 && !hit; y += 2) for (let x = -BOX[0] / 2; x < BOX[0] / 2 && !hit; x += 2) hit = crowded.layout.place(made, { x, y, strategy: "none" });
    if (hit) { roomLeft++; crowded.layout.erase(hit); }
  }
  const snugLargestFirst = makeCloud(snug, { canvas, random: seeded(1) });
  const smallestFirst = makeCloud([...snug].reverse(), { canvas, random: seeded(1), sort: false });
  const fitted = fitCloud(larger, { canvas, seed: 1 });
  const spill = makeCloud(larger, { canvas, random: seeded(1), overflow: true });
  const repeats = makeCloud([1, 2, 3].map(() => ({ text: "Echo", size: 60 })), { canvas, random: seeded(1) });
  const bounds = (text: string, family: string) => {
    const made = new CloudLayout().canvas(canvas).getSprite(text, { font: family, weight: 700, size: 60 })!;
    return [made.x0, made.y0, made.x1, made.y1].join();
  };
  const fractional = new CloudLayout().canvas(canvas).getSprite("Half", { font, size: 40.9 })!;
  const missingSize = new CloudLayout().canvas(canvas).getSprite("Tiny", { font })!;
  let requireResult = "loads";
  try { createRequire(import.meta.url)("d3-cloud"); } catch (error) { requireResult = `throws ${(error as NodeJS.ErrnoException).code}`; }

  return {
    facts: {
      default_random_repeats: same(plain(makeCloud(WORDS, { canvas }).placed), plain(makeCloud(WORDS, { canvas }).placed)),
      same_random_function_used_twice_repeats: same(firstRun, secondRun),
      same_layout_used_twice_repeats: same(plain(twice.placed), again.flatMap((word) => (word ? plain([word]) : []))),
      place_moves_other_words: moved(before.filter((word) => word.text !== "Loop"), afterGrowing),
      added_and_enlarged_words_placed: Boolean(added && grown),
      rebuilding_with_one_more_word_moves_others: moved(base, rebuilt) > 0,
      too_big_words_dropped_without_error: crowded.dropped.length > 0,
      largest_first_drops: snugLargestFirst.dropped.length,
      smallest_first_drops_the_biggest_word: smallestFirst.dropped.some(({ text }) => text === "Motion"),
      fit_loop_drops: fitted.dropped.length,
      repeated_words_placed: repeats.placed.length,
      size_40_9_becomes: fractional.size,
      missing_size_becomes: missingSize.size,
      get_sprite: {
        size_0: sprite("Zero", { size: 0 }), size_minus_5: sprite("Minus", { size: -5 }), size_half: sprite("Half", { size: 0.5 }),
        size_NaN: sprite("Nan", { size: Number.NaN }), size_text_40: sprite("Text", { size: "40" }), empty_text: sprite(""), spaces: sprite("   "),
        long_word_at_40: sprite("x".repeat(60)), long_word_at_120: sprite("x".repeat(60), { size: 120 }),
        misspelt_family: sprite("Lost", { font: '"VCR Clowd"' }), unquoted_family_with_digit: sprite("Digit", { font: "3270 Mono" }),
        rotate_NaN: sprite("Turn", { rotate: Number.NaN }), padding_minus_1: sprite("Pad", { padding: -1 }),
      },
      random_returning_1: attempt(() => makeCloud(WORDS, { canvas, random: () => 1 })),
      no_canvas_in_node: attempt(() => makeCloud(WORDS, { random: seeded(1) })),
      old_api_start_exists: "start" in CloudLayout.prototype,
      old_api_time_interval_exists: "timeInterval" in CloudLayout.prototype,
      require_in_node: requireResult,
      cjk_measured_in_shipped_font: bounds("日本語", font) !== bounds("日本語", '"VCR Clowd"'),
      latin_measured_in_shipped_font: bounds("Motion", font) !== bounds("Motion", '"VCR Clowd"'),
    },
    measured: {
      words: WORDS.length,
      rebuilt_with_24px_word_moved: moved(base, rebuilt), rebuilt_with_100px_word_moved: moved(base, rebuiltLarge),
      dropped_at_180_percent: crowded.dropped.map(({ text }) => text), dropped_words_that_had_room: roomLeft,
      dropped_smallest_first: smallestFirst.dropped.map(({ text }) => text), dropped_at_180_percent_rectangular: makeCloud(larger, { canvas, random: seeded(1), strategy: "rectangular" }).dropped.length,
      fit_scale: fitted.scale, dropped_on_second_use_of_layout: again.filter((word) => word === null).length,
    },
    clouds: { crowded: plain(crowded.placed), smallestFirst: plain(smallestFirst.placed), fitted: plain(fitted.placed), spill: plain(spill.placed), afterGrowing },
  };
}
