# c2pa-node signs a still and a clip, and another reader checks them

## Intent and scope

- **Tool:** `@contentauth/c2pa-node` 0.12.5 (native addon around the Rust SDK c2pa-rs).
- **Claim:** a Node delivery step can sign a VCR-made PNG, JPEG and short MP4 in-process, offline; a reader that is not this package confirms the manifest, the signature and the content hash; the picture and sound are unchanged; and damage is reported.
- **Independent of the tool:** `@trustnxt/c2pa-ts` 0.14.1 (separate TypeScript implementation) reads every signed file. Its trust codes are known to be wrong (`examples/c2pa-ts-read-manifest`), so trust is compared with `openssl verify` instead. Pixels are compared with sharp, frames and audio with ffmpeg.
- **Excluded:** real identities, public trust lists, timestamps from a real authority, CAWG identity assertions, TrustMark watermarks, WebP/AVIF/MOV/WAV, macOS, `@contentauth/c2pa-web`, and any legal or policy meaning of a signature or label.
- **Keys:** `certs.sh` makes a throwaway root, intermediate and signer in ignored `output/` on every run, all with plain fictional names. Nothing here is a credential, and no key is committed.
- **Input:** drawn here with sharp (SVG shapes, no text) and ffmpeg (`testsrc2` and a sine tone). No third-party assets.

## Plan, before running

Run `./run.sh --record`, then `./run.sh`. Both start from an empty `output/` with every proxy variable pointing at a dead port.

1. PNG, JPEG and MP4 sign, and c2pa-ts reports each valid, with a validated signature and a matching content hash.
2. Title, generator, action and digital source type read back exactly as given, through both readers.
3. Decoded pixels (PNG, JPEG), and every video frame and the audio (MP4), equal the unsigned file.
4. One changed byte of picture data, and one changed byte inside the manifest, are each reported invalid by both readers.
5. An expired signer and a wrong-purpose signer (TLS server only) are refused, or the signed file is reported invalid. Record what each reader says.
6. Signing a signed file again keeps the first manifest as the parent, and both signatures validate.
7. Trust: untrusted with no root configured, trusted with the test root, untrusted with a different root; the same answers as `openssl verify`.
8. No network: a loopback server stands in for a timestamp authority and a remote manifest host. It must get no request in the plain sign-and-read path. Record what happens when each URL is set.
9. Recorded, not predicted: an ffmpeg remux, a sharp re-encode, a misspelt assertion label, a wrong MIME type, output path equal to input path, and whether two runs give the same bytes.

**Stop:** if 1, 3 or 4 fails the result is `fail`. Any other failed check stays as `KNOWN FAIL` and the result is `partial`.

## Where the native addon comes from

Read from the 0.12.5 package before installing it (published 2026-12-18 from GitHub Actions):

- The npm tarball already contains `dist/index.node`, a Linux x86_64 build. That file is what ran here. npm's integrity hash covers it.
- `scripts/postinstall.cjs` downloads a zip for the current platform from the project's GitHub release for that version and overwrites the shipped file. It makes **no checksum or signature check**. If the download fails it tries a Rust build.
- pnpm 10 skips that script unless the project allows it, and it was not run here. On Linux x86_64 nothing is missing. On any other platform the package would be left with the Linux addon until the script is allowed (read from the script, not tested).

## Observation, after running

2026-12-29, host `vm`, Linux x86_64, Node 22.24.0, ffmpeg 6.1.1, OpenSSL 3.0.13. c2pa-node 0.12.5 with c2pa-rs 0.92.9 inside, c2pa-ts 0.14.1. All planned checks pass, so the result is **pass** for the claim. A run takes about 5 seconds. Full verdicts are in `expected/result.json`.

**Changed after exploratory runs:** two controls were added so that checks 3 and 8 can be seen to fail (a changed picture byte breaks the decoded comparison; the request counter sees a real request). `cose.ts` was added because the package refuses bad certificates, so readers would never have met one; the same code with the good certificate reads as Trusted. No planned check was loosened.

- **Damage:** nine changed bytes (picture, claim title, source type, in each of three formats) are all invalid to both readers, with the same code in each case.
- **Bad certificates:** both signer classes refuse the expired and the TLS-only certificate. Files forced through with them are invalid to both readers (`signingCredential.expired`, `signingCredential.invalid`).
- **Trust:** agrees with `openssl verify` for the test root, an unrelated root and a missing intermediate. A signer with no known root still gives state `Valid`; only `Trusted` means the chain was found.
- **Network:** no request in the plain path. A separate run in a network namespace holding only loopback also passed, and `strace` showed no connection other than to the loopback stand-in.
- **Rerun:** same size, different bytes. Each manifest box carries a random salt, and manifest ids and ECDSA signatures are random too. A one-off trial with fixed ids and an Ed25519 key still differed, because of the salts.

Silent or destructive behaviour:

1. Output path equal to input path empties the source file (0 bytes) and then throws. A refused certificate also leaves 0 bytes where an earlier good file was.
2. When the check after signing fails (misspelt `c2pa.actions`, no source type), it throws but leaves the bad file on disk. c2pa-ts calls that file valid.
3. A misspelt digital source type, an unknown `c2pa.` label and an unknown manifest field are all signed without complaint and read back as Trusted.
4. Signing a signed file again as `c2pa.created` drops the first manifest and reads as Trusted. The `edit` intent keeps it.
5. Signing a tampered file with `edit` intent also reads as Trusted. The damage is only listed on the ingredient's stored results.
6. If the parent manifest is damaged, the state is Invalid but the active manifest's failure list is empty, and c2pa-ts says valid.
7. A trust root given as a file path, as the package README shows, is ignored without an error, even if the file does not exist. PEM text works.
8. `LocalSigner` with a timestamp URL always fails ("the sync http resolver is not implemented") without sending anything. `CallbackSigner` with `signAsync` does send the request; the stand-in answered 500, so a real timestamp is untested.
9. Reading a file that only points to a remote manifest makes a request by default. `remoteManifestFetch: false` stops it, with an error.
10. An ffmpeg stream copy and a sharp re-encode, even with `keepMetadata`, remove the manifest without a word.

Seen in exploration only: `CallbackSigner` throws "failed to downcast any to boolean" when `directCoseHandling` is left out, as the package README's example does.

**Looked at:** `output/sheet.png`, source, signed and second signing side by side for PNG, JPEG and the frame at 0.5 s of the MP4. The three columns look the same in every row.

**Not run:** c2patool. Neither upstream project serves a Linux file for the 0.29.0 the repository pins (404). Trust is checked against openssl instead.

This shows integrity and chain-of-trust reporting for made-up test certificates. It does not show that any assertion is true, that another verifier would trust a signer, or anything about macOS.
