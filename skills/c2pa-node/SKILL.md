---
name: c2pa-node
description: Sign a finished PNG, JPEG or MP4 with a C2PA manifest from Node, or read and trust-check one in-process, with @contentauth/c2pa-node. Load when a delivery step must add Content Credentials without shelling out to c2patool.
---

# c2pa-node

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Make signing the last step. An ffmpeg `-c copy` or a sharp re-encode drops the manifest silently.
- **Never sign onto the input path**: the source becomes 0 bytes. A refused certificate also empties the output path. Use a new path.
- If signing throws, delete the output: a bad signed file can remain.
- Typos sign cleanly: a wrong `digitalSourceType`, an unknown `c2pa.` label or manifest field still reads `Trusted`. Compare the values you read back.
- A signature does not make an assertion true. Reruns never give the same bytes.
- Tested on Linux x86_64 with test certificates only. For a CLI use `c2patool`; for reading without a native addon, `c2pa-ts`.

## Capability map
- Tested: `Builder` (`sign`, `signAsync`, `setIntent`), `Reader`, `LocalSigner`, `CallbackSigner`, `Context` trust.
- Documented, untested: archives, `Trustmark` (downloads models), identity assertions. [API](https://contentauth.github.io/c2pa-js/node/)

## Install and doctor
```sh
pnpm add @contentauth/c2pa-node@0.12.5
```
The package holds a Linux x86_64 addon. Elsewhere its install script must be allowed (`pnpm approve-builds`; untested); it downloads the addon from GitHub without a checksum. `vcr doctor` does not check it.

## Smoke test
```sh
examples/c2pa-node-sign-verify/run.sh
# expect: c2pa-node-sign-verify: OK
```

## Recipe
```js
import { Builder, Context, LocalSigner, Reader } from "@contentauth/c2pa-node";
const signer = LocalSigner.newSigner(chainPem, keyPem, "es256"); // Buffers: signer then intermediate
const builder = await Builder.withJsonAsync({
  title: "Title", claim_generator_info: [{ name: "MyStudio", version: "1.0" }],
  assertions: [{ label: "c2pa.actions.v2", data: { actions: [{ action: "c2pa.created",
    digitalSourceType: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" }] } }],
});
builder.sign(signer, { path: "in.mp4", mimeType: "video/mp4" }, { path: "signed.mp4" });
const context = new Context({ trust: { trustAnchors: rootPemText } });
const reader = await Reader.fromAsset({ path: "signed.mp4", mimeType: "video/mp4" }, context);
reader?.json().validation_state; // null reader: no manifest
```
- `Trusted`: chain found. `Valid`: intact, signer **not** trusted. Judge by state: a damaged parent gives `Invalid` with an empty active failure list.
- Pass roots as PEM text. A file path is ignored silently, though the README shows one.
- Already signed input: use `assertions: []` and `builder.setIntent("edit")`. Signing it as `c2pa.created` drops the first manifest. Read the input first: a tampered parent still gives `Trusted`.
- Offline by default when signing. Reading a file with a remote manifest URL makes a request; set `verify: { remoteManifestFetch: false }` to refuse.

## Troubleshooting
- "the sync http resolver is not implemented": `LocalSigner` cannot use a timestamp URL. `CallbackSigner` with `signAsync` sends the request (a real reply is untested).
- "failed to downcast any to boolean": give `CallbackSigner` `directCoseHandling: false`; the README omits it.
- "first action must be created or opened": misspelt or missing actions assertion.
- "type is unsupported": use `image/jpeg`, not `image/jpg`.
- "the certificate is invalid": wrong purpose; the fixture's `emailProtection` works.

## Official docs
- [README](https://github.com/contentauth/c2pa-js/blob/main/packages/c2pa-node/README.md), [settings](https://github.com/contentauth/c2pa-rs)
