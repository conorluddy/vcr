// Anonymous GETs only. Generic identification: the docs ask for a contact email, which is left out.
import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const api = "https://api.artic.edu/api/v1/artworks";
const iiif = "https://www.artic.edu/iiif/2";
const headers = { "User-Agent": "vcr-fixture/1.0", "AIC-User-Agent": "vcr-fixture/1.0" };
const rmseLimit = 0.08;

async function get(url) {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const response = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(60000) });
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, type: (response.headers.get("content-type") ?? "").split(";")[0], location: response.headers.get("location"), body };
}

function requireOk(response, label) {
  if (response.status !== 200) throw new Error(`${label}: expected 200, got ${response.status}`);
  return response;
}

async function getRecord(id) {
  const fields = "id,title,artist_title,is_public_domain,image_id,thumbnail";
  return JSON.parse(requireOk(await get(`${api}/${id}?fields=${fields}`), `record ${id}`).body);
}

const size = (path) => execFileSync("magick", ["identify", "-format", "%wx%h", path]).toString();

function save(name, response) {
  writeFileSync(`output/${name}`, response.body);
  return `output/${name}`;
}

// What the server said, reduced to stable fields.
function describe(response) {
  const isImage = response.status === 200 && response.type === "image/jpeg";
  if (isImage) return { status: 200, size: size(save("probe.jpg", response)) };
  if (response.location) return { status: response.status, location: response.location.replace(iiif, "") };
  const reason = response.body.toString().match(/allowlist policy|scales in excess of 100%|NoSuchFileException/)?.[0];
  return { status: response.status, ...(reason && { reason }) };
}

const checks = {};
function check(name, isOk) {
  checks[name] = isOk;
  if (!isOk) console.log(`KNOWN FAIL ${name}`);
}

const work = await getRecord(27992);
const { data, info } = work;
const restricted = (await getRecord(6565)).data;
const small = (await getRecord(4)).data;
const image = `${iiif}/${data.image_id}`;

check("record 27992 is public domain with an image_id", data.is_public_domain === true && Boolean(data.image_id));
check("record license_text names CC0 and CC BY", /CC0/.test(info.license_text) && /CC-By/.test(info.license_text));

const iiifInfo = JSON.parse(requireOk(await get(`${image}/info.json`), "info.json").body);
check("info.json size equals the record's 9310x6237", [iiifInfo, data.thumbnail].every((s) => s.width === 9310 && s.height === 6237));

const isExpectedFull = (path) => size(path) === `843x${Math.round((iiifInfo.height * 843) / iiifInfo.width)}`;
const full = save("full-843.jpg", requireOk(await get(`${image}/full/843,/0/default.jpg`), "full/843"));
const narrow = save("full-400.jpg", requireOk(await get(`${image}/full/400,/0/default.jpg`), "full/400"));
const large = save("full-1686.jpg", requireOk(await get(`${image}/full/1686,/0/default.jpg`), "full/1686"));
check("full/843 decodes to 843x565", isExpectedFull(full));
check("negative control: the full/400 file fails the 843x565 check", !isExpectedFull(narrow));

const observed = {};
const crop = await get(`${image}/3000,2000,1200,800/600,/0/default.jpg`);
const percentCrop = await get(`${image}/pct:50,50,10,10/200,/0/default.jpg`);
observed.cropPx = describe(crop);
observed.cropPct = describe(percentCrop);
check("claim: pixel region by IIIF address returns a 600 px wide JPEG", observed.cropPx.status === 200 && observed.cropPx.size?.startsWith("600x"));
check("claim: percent region by IIIF address returns a 200 px wide JPEG", observed.cropPct.status === 200 && observed.cropPct.size?.startsWith("200x"));

// Fallback: cut the same region (in 1686 px space) from the large file and compare with the 843 file.
const scale = 1686 / iiifInfo.width;
const [x, y, w, h] = [3000, 2000, 1200, 800].map((v) => Math.round(v * scale));
execFileSync("magick", [large, "-crop", `${w}x${h}+${x}+${y}`, "+repage", "output/detail-local.jpg"]);
execFileSync("magick", [full, "-resize", "1686x1130!", "output/upscaled.png"]);

function rmseAt(offsetX) {
  execFileSync("magick", ["output/upscaled.png", "-crop", `${w}x${h}+${offsetX}+${y}`, "+repage", "output/region.png"]);
  // `compare` exits 1 when images differ and prints "absolute (normalised)" to stderr.
  const result = spawnSync("magick", ["compare", "-metric", "RMSE", "output/detail-local.jpg", "output/region.png", "null:"]);
  return Number(result.stderr.toString().match(/\(([\d.e-]+)\)/)?.[1]);
}
const match = rmseAt(x);
const shifted = rmseAt(x + 200);
check("local crop of full/1686 is 217x145 and matches full/843", size("output/detail-local.jpg") === "217x145" && match < rmseLimit);
check("negative control: an area shifted 200 px does not match", shifted > rmseLimit && shifted > 2 * match);

observed.publicWidth844 = describe(await get(`${image}/full/844,/0/default.jpg`));
observed.publicWidth2000 = describe(await get(`${image}/full/2000,/0/default.jpg`));
observed.restrictedFlag = restricted.is_public_domain;
observed.restrictedWidth843 = describe(await get(`${iiif}/${restricted.image_id}/full/843,/0/default.jpg`));
observed.restrictedWidth1686 = describe(await get(`${iiif}/${restricted.image_id}/full/1686,/0/default.jpg`));
observed.smallOriginalWidth = small.thumbnail.width;
for (const width of [400, 843, 1686]) {
  observed[`smallWidth${width}`] = describe(await get(`${iiif}/${small.image_id}/full/${width},/0/default.jpg`));
}
observed.missingImage = describe(await get(`${iiif}/00000000-0000-0000-0000-000000000000/full/200,/0/default.jpg`));
observed.missingArtwork = (await get(`${api}/999999999`)).status;
observed.malformedArtworkId = (await get(`${api}/abc`)).status;

writeFileSync("output/checks.json", JSON.stringify(checks, null, 2) + "\n");
writeFileSync("output/observed.json", JSON.stringify(observed, null, 2) + "\n");
console.log(`rmse match ${match.toFixed(4)}, shifted ${shifted.toFixed(4)}`);
console.log(`checks: ${Object.keys(checks).length}; failed: ${Object.values(checks).filter((ok) => !ok).length}`);
