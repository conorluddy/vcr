# Japanese caption lines broken between phrases

## Intent and scope

- **Claim:** BudouX gives phrase boundaries for Japanese text that a caption wrapper can use, so no line ends inside a phrase.
- **Not covered:** Chinese and Thai models, the HTML and web component routes, the Python and Java versions, model accuracy on real scripts, and line lengths in pixels.
- **Sources and licences:** [repository](https://github.com/google/budoux), Apache-2.0; the model ships in the package. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- Three sentences written for this fixture; 13 full-width characters per line.
- The reference is a list of 16 units marked by hand, such as 道具を, that must not be split. A plain wrap at 13 characters is the baseline.
- Checks: phrases join back to the input; at least three phrases each; no line over the limit; neither the lines nor any phrase boundary falls inside a marked unit; the plain wrap does break at least one; a repeat parse is the same. The phrases are recorded, so a model change shows as a diff.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `budoux-phrase-breaks: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. BudouX 0.11.0. Each sentence wrapped to two lines and no marked unit was split. The plain wrap split two, 道具を and 改行して. Example: 「今日は天気がとても良いので / 散歩に行きました。」. No native reader has reviewed the breaks or the marked units.

Deviation: the first version only checked that lines ended on BudouX's own boundaries, which its wrapping code guaranteed. The marked units and the plain-wrap baseline replaced it.
