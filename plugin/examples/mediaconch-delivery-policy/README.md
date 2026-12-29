# MediaConch delivery policy

## Intent and scope

- Tool: MediaConch CLI 25.04 with MediaInfoLib 25.04 and ZenLib 0.4.41, built from pinned GitHub tags by `build.sh`.
- Claim: a delivery policy written in XML passes a right master and refuses each master that breaks one rule, naming that rule, in a report a script can gate on.
- Two policies: a web MP4 (H.264, AAC) and a ProRes 422 HQ MOV (24-bit PCM). Every master is made by ffmpeg.
- Exclusions: the Matroska, FFV1 and LPCM conformance checks, MediaTrace (`scope="mmt"`) rules, comparison with a reference file, the GUI, the daemon, watch folders, plugins, HDR metadata, picture and sound quality. A well-formed rule that states the wrong delivery spec is outside what any gate can see.
- Sources: https://github.com/MediaArea/MediaConch_SourceCode at v25.04 (its LICENSE, `Tools/Policies/README.md` and source), checked 2026-12-29.
- Environment: Linux x86_64. Needs git, cmake, g++, autotools and ffmpeg. The build lands in ignored `output/build`; `run.sh` sets HOME to `output/home`, because the tool writes a configuration and data folder there.

## Plan, before running

Written after reading the 25.04 source and before the first run of the tool.

1. **Version.** The binary reports 25.04.
2. **The masters are what they claim.** ffprobe facts of each faulty master differ from the right master only in the keys declared for that fault in `masters.py`. A small MP4 atom reader confirms the `colr` box where ffprobe shows only the merged answer.
3. **Right masters pass**, and the number of rules in the report equals the number in the policy file.
4. **Each faulty master is refused, naming exactly the declared rules.** Would fail if a rule missed its fault or an unrelated rule fired.
5. **Reports agree.** XML, JSON and text name the same failed rules.
6. **Exit code.** mediaconch exits non-zero when a policy fails. The source suggests it always returns 0; it stays a check because a script would try this first.
7. **Defective policies are not accepted in silence.** Each policy in `defects.py` has one mistake and judges a master it was meant to refuse. The tool should refuse the policy or fail the master, never report a pass.
8. **Files that cannot be judged are never passed.** Missing file, empty file, text named .mp4, MP4 cut before its index, MP4 cut in the middle of its picture data.
9. **`gate.py` separates pass, refused and not judged** (exit 0, 1, 2). It must return 0 for the two right masters, 1 with the same rule names for each faulty one, and never 0 for the defects of check 7 or the first four files of check 8. This includes a policy that checks nothing.
10. **A batch is judged file by file.** One command with a right and a wrong master gives each its own verdict, in both orders. The source looks as if the second file inherits the first one's verdict.

Stop if the build fails or if a right master cannot be made. A failed check stays as KNOWN FAIL and the result is partial.

## Observation, after running

- 2026-12-29, Linux x86_64 (host `vm`), MediaConch 25.04, MediaInfoLib 25.04, ffmpeg 6.1.1, g++ 13.3.0. **Partial.**
- The build took 1,266 s with two jobs on a busy 4-core machine. After it, `run.sh` took 74 s including the 34 encodes under load, and 39 s with the masters kept in `output/`. Every `mediaconch` call sleeps for half a second, so `check.py` runs eight at a time.
- Both right masters pass with 21 of 21 rules run. 31 of 32 faulty masters are refused by exactly the declared rule names, in XML, JSON and text alike.
- **KNOWN FAIL, conflicting colour tags.** With BT.709 in the `colr` box and BT.2020 in the H.264 stream, the primaries rule passes. MediaInfo reports the container's answer and puts the other in `colour_primaries_Original`.
- **KNOWN FAIL, exit code.** Every refused master exits 0. So do an unparsable policy, an empty policy file and XML that is no policy, which print no verdict. Only a missing policy file or a missing master exits 1.
- **KNOWN FAIL, defective policies.** 10 of 24 pass the master they were meant to refuse. A policy with no rules prints `pass!`, as a real pass does; only `rules_run="0"` in the XML differs. A misspelt `operator` attribute turns the rule into "the field exists". `<rul>` is dropped. A limit with a unit is compared as text: 5452576 passes `<= 800 kb/s`. Without `occurrence` one matching track is enough, and `occurrence="all"` skips a track that lacks the field.
- Loud mistakes, which refuse right masters too: a misspelt field, a lower-case tracktype, `=` against `720 pixels`, operators `equals` and `==`. `level="info"` and `level="warn"` end as info and warn, neither pass nor fail. `value-short-number` turned out not to be a mistake: 30 equals 30.000, because numbers are compared as numbers.
- **KNOWN FAIL, truncated file.** An MP4 cut to half its bytes, index at the front, passes all 21 rules. ffmpeg refuses to decode it.
- **KNOWN FAIL, batch.** The second file in one command gets the first file's outcome: a master whose height rule says fail is reported as pass, and a right one after a wrong one as fail. The rule lines are correct; the policy outcome, the default output and the CSV `overall` column (seen in a hand run) are not.
- `gate.py` gives 0 for both right masters, 1 with the same rule names for the 31 refused ones, and never 0 for the 24 defects. It inherits the two misses above when the policy is `web-mp4.xml`.
- The text report prints the pass count as "Info count".
- Looked at: one frame from seven MP4 and four MOV masters. All show the same test pattern; the faults cannot be seen, which is why they need a policy.

Changes after the first run:

- `policies/web-mp4-strict.xml` and its check are new. It asks that `colour_primaries_Source` and its three siblings say `Container / Stream`, and that `extra/IsTruncated` is absent. It refuses the conflicting and the truncated master and still refuses the other 20 web faults. A master that carries colour tags in only one place is refused as well.
- `gate.py` allows that one absence test. The code of check 9 first demanded exit 2 for every defect, stricter than the plan; it now follows the plan.
- Web masters went from 2 s to 1 s to save time, and the duration limits with them. Every verdict was the same at 2 s.
- The exit code, right-master outcome and empty-policy facts were added to `expected/result.json`.

Wrong-input proof: `SABOTAGE=1 ./run.sh` puts the right master in the place of the 718-line one. The run then fails, because `web-height-718` comes back as a pass.

Licences read in the sources: MediaConch and MediaInfoLib BSD-2-Clause, ZenLib zlib, libxml2, libxslt and jansson MIT-style. MediaInfoLib bundles Brian Gladman's HMAC code, offered under a BSD-style licence or the GPL at the user's choice. MediaConch's `debian/copyright` still says MPL-2.0, against its LICENSE file.
