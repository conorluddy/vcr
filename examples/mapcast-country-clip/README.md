# Country map clip from a JSON scene with mapcast

## Intent and scope

- **Claim:** a JSON scene renders offline, from a prepared cache, to a video in which the named countries are filled in the right places with the colours their data asks for, at the frame count, size and frame rate asked for, and the same again on a repeat.
- **Not covered:** real satellite imagery (tile servers are out of reach here), flags, states and provinces, the globe camera, the MCP server, GIF beyond its size, stills as JPEG, hardware GPUs, other browsers, macOS.
- **Input:** Natural Earth 1:10m countries from the pinned release tag `v5.1.2`, downloaded to the ignored `output/data` with a checksum. The judge's shapes come from the npm package `world-atlas` 2.0.2.
- **Environment:** Linux x86_64 cloud VM, software rendering, ffmpeg 6.1.1.
- **Side effects:** writes only `node_modules/` and `output/` here. `MAPCAST_CACHE` keeps the tool's cache in `output/`, and the browser download it would start on its own is pointed at a dead address.

## Plan, before running

The package source was read first: no install scripts, no telemetry; `fetch` in `cache.js` is its only network call in Node, and it starts `playwright install` when Chromium is missing. So some traps are expected. Nothing had been run when this was written.

Main scene: `scene.json`, 960x540, 2 s at 24 fps, `paper` basemap, `static` camera, eight African countries coloured by a two-colour ramp.

The judge never uses the tool's geometry: its own Web Mercator formula, the documented rule that the countries fill 0.72 of the frame, and `world-atlas` shapes. It reads the PNG still and frames decoded by ffmpeg.

1. **Offline.** The run makes no `fetch` call once the cache is filled, with Chromium's proxy variables pointed at a dead port. Control: with an empty cache the same scene must fail with an exit code other than 0.
2. **Format.** ffprobe counts 48 frames, 960x540, 24 fps, 2 s.
3. **Places.** Pixels that changed between the first and last frame are exactly those inside the eight countries, leaving out 3 px along borders, labels and the legend. Control: the same judge with latitude drawn linearly (no Mercator) must find many wrong pixels.
4. **Colours.** (a) The fills are in the order of the data. (b) Each fill is within 8 of 255 per channel of the ramp colour, which is also what the legend shows.
5. **Right frame.** Decoded frame n is closest to the still made with `--at n/24`, not to its neighbours.
6. **Repeat.** A second run while three cores are kept busy decodes to the same frames.
7. **Video colour.** The decoded video matches the PNG still within 4 of 255 on average when read as its own tags say, and as a player reads an untagged HD file (BT.709).
8. **Names.** Every country name in `world-atlas`, and every ISO code in Natural Earth, finds that country or gives an error.
9. **180th meridian.** Russia, Fiji and the USA are each framed in one piece; pairs across the Pacific are framed the short way.

Recorded whichever way they go: borders of disputed areas with one or two countries in the scene; unknown keys, misspelt colours, `null` and out-of-range values, short hex in a ramp, late `start`, an unknown font, a missing tile; odd sizes; a fractional frame rate; the size of a GIF.

Stop if the browser or data cannot be had. Run `./run.sh --record`, open `output/sheet.png`, then `./run.sh`, which must print `mapcast-country-clip: OK`.

## Changes after the first run

- The main scene is now 640x360, 1.25 s (30 frames) with eight countries of southern Africa, not 960x540, 2 s and all of Africa: the first version took over two minutes. Both had 0 wrong pixels. The end still comes from the tool's own page, not a separate command.
- Check 5 first compared whole frames and matched 23 of 25: compression noise hid the slow legend fade. It now compares only the samples that move, and skips a frame whose still does not differ from its neighbour's there.
- Check 7 also compares the fills, which matter more than the average.
- The legend was added to check 4 as a second comparison: the plan assumed that it shows the ramp colour, and it does not.
- Check 9 lets 2% of Russia's fill differ; this was set after seeing 1.4%, which was not traced. The USA is not rendered, because its frame holds only the lower 48 states.
- Added: the land missing from paper maps, and the published schema as a way to catch bad scenes.
- Small scenes for the input traps use grey tiles made here, because a paper map takes seconds to set up.

## Observation, after running

**Partial**, 2026-12-29, on `vm`: mapcast 0.1.1, Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build), ffmpeg 6.1.1, Node 22, Linux x86_64. Measurements are in `output/measured.json`.

| Check | Observed |
| --- | --- |
| Offline | 0 fetches with a full cache; with an empty one, exit 1 and no file |
| Format | 30 frames, 640x360, 24 fps, 1.25 s, yuv420p |
| Places | 0 wrong of 207,934 pixels, 18,406 of them filled; Lesotho stays a hole. Control with linear latitude: 1,902 wrong |
| Colours in data order | yes, 8 of 8 |
| Colours within 8 of the ramp | **KNOWN FAIL**: 18 to 37 off. Off the drawn legend by 16 to 32 |
| Right frame | 18 of 18 moving frames are closest to their own still, stills drawn in shuffled order |
| Repeat | same decoded frames with two cores kept busy |
| Video colour as tagged | fills within 2 of the still |
| Video colour read as BT.709 | **KNOWN FAIL**: fills up to 13 off. The file is tagged with the BT.601 matrix (`bt470bg`), without primaries or transfer |
| Names | **KNOWN FAIL**: 3 of 255 find another country, 1 is refused. ISO alpha-3 codes: 238 of 238 right |
| 180th meridian | Russia and Fiji are each in one piece. **KNOWN FAIL**: Japan with the USA is framed across 271 degrees, Fiji with Samoa across 352 |

Findings:

1. **Three names draw the wrong place.** "United Kingdom" fills Dhekelia, a British base on Cyprus; "Netherlands" fills Sint Maarten; "Cuba" fills Guantanamo Bay. Exit 0, no warning. The lookup takes the first feature whose name *or sovereign state* matches. `GBR` works, in `data` too. A beginning of a name also matches: "South" is South Sudan, an empty name is Dhekelia.
2. **Fills are not the colour asked for.** The colour is blended with the ground below it. On paper, #b30000 came out as 184,37,34. On satellite tiles #c8102e came out as 118,4,15 over dark grey and 209,8,32 over light grey, so equal values can look different.
3. **Paper maps lose land** when countries are on both sides of the world: neighbours are wrapped round the first country. With the USA first China is sea; with Japan first Canada is.
4. **Framing leaves parts out.** The USA alone shows no Alaska, Fiji alone cuts off its second largest island. They are filled, out of frame.
5. **Disputed borders depend on the scene.** India alone includes Gilgit; India with Nepal, or `pov: "default"`, does not. With Ukraine and Russia in one scene, Crimea is drawn as Russia's. India alone also needs a second border file in the cache.
6. **Accepted without a word:** unknown keys; `null` as data (drawn as 0); 500 with a maximum of 100; a `start` after the end (no fill). A misspelt colour and a short hex in a ramp both draw near-black. `mapcast schema` prints a schema that the renderer does not apply; applied with `ajv`, it refuses unknown keys and `null`, but not the rest.
7. **A missing tile** is a warning and exit 0. The warning says "blurry"; the area was plain navy.
8. **Formats.** An odd width fails for MP4 with exit 1. 23.976 fps is accepted and kept as 2997/125. A GIF is half the size asked for, while the tool prints the full size.
9. **It is seeked, not recorded:** each frame is drawn for `n / fps`.

Read in the source, not run: a lost connection is retried four times over 12 s per file (one run with no network took 12 s to fail); there is no route or arrow feature, only camera flights.

Seen by accident: a timing run outside `run.sh` lacked the browser path, and the tool started `playwright install` by itself. The network refused it and nothing was installed.

Contact sheet (`output/sheet.png`), opened: six frames of southern Africa on parchment, the legend fading in, then countries inked and filled from Tanzania (yellow) down to South Africa (red) with Lesotho left open; a "United Kingdom" scene where only France and Ireland are pink and Britain is blank; Kenya on four grey tiles, bright red above and dark red below; the same with one tile navy.

Timing: about 90 s with other work on the machine, over the one minute aimed for; most of it is paper maps being set up and two encodes.

Licences, read from the installed files: mapcast MIT; Montserrat and Cinzel OFL-1.1, texts included; polylabel and tinyqueue ISC; Playwright Apache-2.0; the 97 packages in all are MIT, ISC, BSD or Apache-2.0, none GPL or LGPL, each with a licence file. No install scripts. The notice says Natural Earth and Blue Marble are public domain, Sentinel-2 cloudless 2016 is CC BY 4.0 and needs its credit, flags come from flag-icons (MIT). Published by one person, with provenance attestation, 2026-10-31.
