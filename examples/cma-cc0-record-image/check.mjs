// Anonymous GET only, no key or account. Generic User-Agent.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const base = "https://openaccess-api.clevelandart.org/api/artworks/";
const headers = { "User-Agent": "vcr-fixture/1.0" };
let requestCount = 0;

// 504s were seen on uncached queries while the same query answered later.
// A 500 is this API's answer to an unknown `fields` name, so that probe does not retry it.
async function request(url, retryFrom = 500) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    requestCount++;
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(90000) });
      if (response.status < retryFrom) {
        return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
      }
    } catch (error) {
      console.log(`attempt ${attempt} ${url}: ${error.message}`);
    }
    if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 10000 * attempt));
  }
  console.error(`unreachable: ${url}`);
  process.exit(3);
}

async function getJson(path) {
  const { status, bytes } = await request(base + path);
  if (status !== 200) throw new Error(`expected 200, got ${status} for ${path}`);
  return JSON.parse(bytes);
}

const search = (query) => getJson(`?${query}&limit=100&fields=id,share_license_status,images`);
const isAllCc0 = (items) => items.length > 0 && items.every((r) => r.share_license_status === "CC0");
const isAllCopyrighted = (items) => items.length > 0 && items.every((r) => r.share_license_status === "Copyrighted");
const matchesSize = (decoded, stated) => decoded.width === Number(stated.width) && decoded.height === Number(stated.height);

const checks = {};
const knownFailures = [];
const observed = {};
function check(name, isOk, detail) {
  checks[name] = isOk;
  if (!isOk) knownFailures.push(`${name}: ${detail}`);
}

// === CLAIM ===
const unfiltered = await search("q=horse");
const cc0 = await search("q=horse&cc0");
const cc0WithImage = await search("q=horse&cc0&has_image=1");
check("cc0SearchReturnsOnlyCc0", isAllCc0(cc0.data), "non-CC0 item returned");
check("cc0HasImageReturnsOnlyCc0WithWebUrl", isAllCc0(cc0WithImage.data) && cc0WithImage.data.every((r) => r.images?.web?.url), "item without CC0 or web url");

const { data: work } = await getJson("94979");
writeFileSync("output/record.json", JSON.stringify(work, null, 2) + "\n");
const { web, print, full } = work.images;
check(
  "recordIsCc0WithThreeRenditions",
  work.accession_number === "1915.534" && work.share_license_status === "CC0" && work.copyright === null &&
    [web, print, full].every((i) => i?.url && i.width && i.height && i.filesize),
  "missing field",
);

const image = await request(web.url);
if (image.status !== 200) throw new Error(`image answered ${image.status}: ${web.url}`);
writeFileSync("output/web.jpg", image.bytes);
const sips = execFileSync("sips", ["-g", "format", "-g", "pixelWidth", "-g", "pixelHeight", "output/web.jpg"], { encoding: "utf8" });
const decoded = {
  format: sips.match(/format: (\w+)/)?.[1],
  width: Number(sips.match(/pixelWidth: (\d+)/)?.[1]),
  height: Number(sips.match(/pixelHeight: (\d+)/)?.[1]),
};
check("webDimensionsEqualRecord", decoded.format === "jpeg" && matchesSize(decoded, web), JSON.stringify(decoded));
check("webByteCountEqualsRecordFilesize", image.bytes.length === Number(web.filesize), `got ${image.bytes.length}, record says ${web.filesize}`);

// === NEGATIVE CONTROLS ===
if (isAllCc0(unfiltered.data)) throw new Error("negative control: unfiltered search passed the CC0 check");
if (matchesSize(decoded, print)) throw new Error("negative control: print dimensions passed the web size check");

// === BEHAVIOUR PROBES ===
const missing = await request(`${base}999999999`);
observed.wrongId = { status: missing.status, body: missing.bytes.toString() };

for (const [label, id] of [["copyrightedWork", 124245], ["cc0WorkWithoutImage", 145413]]) {
  const { data } = await getJson(String(id));
  observed[label] = { id, licence: data.share_license_status, images: data.images, hasCopyrightText: Boolean(data.copyright) };
}

const copyrighted = await search("q=horse&copyrighted");
for (const query of ["cc0=0", "cc0=false", "copyrighted=0"]) {
  const result = await search(`q=horse&${query}`);
  observed[query] = {
    everyItemCopyrighted: isAllCopyrighted(result.data),
    sameTotalAsCopyrighted: result.info.total === copyrighted.info.total,
  };
}

for (const query of ["ccO", "CC0", "license=cc0", "share_license_status=CC0"]) {
  const result = await search(`q=horse&${query}`);
  observed[query] = {
    sameTotalAsUnfiltered: result.info.total === unfiltered.info.total,
    listedInInfoParameters: query.split("=")[0] in result.info.parameters,
  };
}

const hasImageTrue = await search("q=horse&has_image=true");
observed["has_image=true"] = {
  sameTotalAsUnfiltered: hasImageTrue.info.total === unfiltered.info.total,
  listedInInfoParameters: "has_image" in hasImageTrue.info.parameters,
};
observed["cc0 alone includes works without images"] = cc0.info.total > cc0WithImage.info.total;
observed["type=painting"] = { total: (await search("q=horse&cc0&type=painting")).info.total };
observed["type=Painting"] = { hasResults: (await search("q=horse&cc0&type=Painting")).info.total > 0 };

const badField = await request(`${base}?limit=1&fields=id,bogus`, 501);
observed.unknownFieldsName = { status: badField.status };

for (const limit of [0, 5000]) {
  observed[`limit=${limit}`] = { returned: (await getJson(`?limit=${limit}&fields=id`)).data.length };
}

writeFileSync("output/metrics.json", JSON.stringify({ checks, web: { ...decoded, statedFilesize: Number(web.filesize), downloadedBytes: image.bytes.length }, observed }, null, 2) + "\n");
console.log(`requests made: ${requestCount}; failed checks: ${knownFailures.length}`);
knownFailures.forEach((m) => console.log(`KNOWN FAIL ${m}`));
