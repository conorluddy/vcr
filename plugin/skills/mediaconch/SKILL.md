---
name: mediaconch
description: Gate a delivery master against a written XML policy (codec, size, rate, colour, audio) with the MediaConch CLI and name each broken rule. Load before writing a policy or trusting a pass; use mediainfo or ffprobe just to read a file.
---

# MediaConch

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Evidence is partial: CLI 25.04, Linux x86_64. Two policies refused 31 of 32 faulty masters by rule name. But:
- **The exit code is 0 when a master fails**, and when the policy cannot be parsed. Read the XML.
- **One master per command.** Later files get the first file's outcome, so a wrong master after a right one says `pass!`.
- **A policy with no rules prints `pass!`.** Check `rules_run` against the rules you wrote.
- A misspelt `operator` attribute only tests that the field exists; `<rul>` is ignored.
- `<= 800 kb/s` compares as text and passed 5452576. Write plain numbers in MediaInfo's unit.
- An MP4 cut in half passed, and so did BT.709 in the container over BT.2020 in the stream.

It reads metadata only. For picture quality use vmaf.

## Capability map
| Area | VCR |
| --- | --- |
| XML policy, `--Policy`, text, XML and JSON reports | tested |
| Simple output, `--PolicyVerbosity` | used |
| CSV, HTML, `--CreatePolicy`, `--PolicyReferenceFile`, `scope="mmt"` | untested |
| Matroska, FFV1, LPCM checks; daemon, GUI, plugins | untested |

Policy syntax: [Tools/Policies](https://github.com/MediaArea/MediaConch_SourceCode/tree/v25.04/Tools/Policies).

## Install and doctor
`build.sh` in the example builds 25.04 from pinned sources (needs cmake, g++ and autotools; 21 minutes on a busy machine). On macOS try `brew install mediaconch` (untested). `vcr doctor` runs `mediaconch --Version`. It writes to `~/.config` and `~/.local/share/MediaConch`.

## Smoke test
```sh
vcr example create mediaconch-delivery-policy
examples/mediaconch-delivery-policy/run.sh | tail -1
# expect: mediaconch-delivery-policy: OK
```

## Write a policy
Start from `policies/web-mp4-strict.xml` or `prores-mov.xml`.
```xml
<policy type="and" name="Web master">
  <rule name="one video track" tracktype="General" occurrence="1" value="VideoCount" operator="=">1</rule>
  <rule name="height" tracktype="Video" occurrence="1" value="Height" operator="=">720</rule>
</policy>
```
- `value` is the MediaInfo field; the text is the wanted value. List fields with `mediaconch -mi -fx master.mp4`.
- Use `=`, `<=` and `>=`: they fail when the field is absent. `must not exist` passes if you misspell the field.
- Give every rule an `occurrence` number and fix `VideoCount` and `AudioCount`. Without a number one good track is enough; `all` skips tracks that lack the field.
- Keep `type="and"` and no `level`: `info` and `warn` are neither pass nor fail.
- Colour: also ask that `colour_primaries_Source` is `Container / Stream`. Truncation: `extra/IsTruncated` must not exist.
- `DELIVERY-COLOR-TAGS`, `DELIVERY-RANGE-LIMITED` and `DELIVERY-FPS-CONSTANT` own the values.

## Gate a master
```sh
python3 gate.py mediaconch policies/web-mp4-strict.xml master.mp4
```
Exit 0 passed, 1 refused with rule names, 2 not judged. It rejects loose policies and checks that every rule ran. Then prove the policy: feed it one master per rule that breaks it.

## Troubleshooting
- `actual=""`: the field is absent or misspelt, or the track type has the wrong case (`Video`).
- No verdict, exit 0: the policy is not well-formed XML.
- `N/A!`: no policy was given.

## Official docs
- [MediaConch 25.04](https://github.com/MediaArea/MediaConch_SourceCode/tree/v25.04), BSD-2-Clause
