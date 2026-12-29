// Anonymous GETs only, sequential and spaced, generic User-Agent. Images stay in ignored output/.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const api = "https://collectionapi.metmuseum.org/public/collection";
const headers = { "User-Agent": "vcr-fixture/1.0" };
const pinnedId = 436535;
const restrictedId = 488978; // Pollock, Autumn Rhythm: not public domain
const listedButMissingId = 839296; // returned by search, not by the object endpoint
let requestCount = 0;

async function get(url, options = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    requestCount++;
    await new Promise((resolve) => setTimeout(resolve, 400 * attempt * attempt));
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(60000), ...options });
      if (response.status !== 429 && response.status < 500) {
        return { status: response.status, headers: response.headers, body: Buffer.from(await response.arrayBuffer()) };
      }
      console.error(`attempt ${attempt}: HTTP ${response.status} ${url}`);
    } catch (error) {
      console.error(`attempt ${attempt}: ${error.message} ${url}`);
    }
  }
  console.error(`unreachable: ${url}`);
  process.exit(3);
}

async function getJson(path) {
  const response = await get(`${api}${path}`);
  try {
    return { ...response, json: JSON.parse(response.body) };
  } catch {
    console.error(`not JSON (bot challenge?): HTTP ${response.status} ${path}`);
    process.exit(3);
  }
}

async function download(url, file) {
  if (!url) return null;
  const response = await get(url);
  writeFileSync(file, response.body);
  if (response.status !== 200) return null;
  const [format, width, height] = execFileSync("magick", ["identify", "-format", "%m %w %h", file]).toString().split(" ");
  return { contentType: response.headers.get("content-type"), format, width: Number(width), height: Number(height), bytes: response.body.length };
}

// The claim. Also run against wrong inputs below, which it must reject.
function verify(record, original, small) {
  const overall = record.measurements?.find((m) => m.elementName === "Overall")?.elementMeasurements;
  const isJpeg = (image) => image?.contentType === "image/jpeg" && image?.format === "JPEG";
  const isMetUrl = (url) => url?.startsWith("https://images.metmuseum.org/");
  const aspect = (image) => image.width / image.height;
  const isWithin = (a, b, tolerance) => Math.abs(a / b - 1) <= tolerance;
  return {
    "record identity: id, title, artist, accession number": record.objectID === pinnedId && record.title === "Wheat Field with Cypresses" && record.artistDisplayName === "Vincent van Gogh" && record.accessionNumber === "1993.132",
    "isPublicDomain is true": record.isPublicDomain === true,
    "both image URLs are https on images.metmuseum.org": isMetUrl(record.primaryImage) && isMetUrl(record.primaryImageSmall),
    "both download and decode as JPEG": Boolean(isJpeg(original) && isJpeg(small)),
    "original edges >= 2000 px, small is smaller": Boolean(original && small && Math.min(original.width, original.height) >= 2000 && Math.max(small.width, small.height) < Math.max(original.width, original.height)),
    "small and original aspect within 1%": Boolean(original && small && isWithin(aspect(small), aspect(original), 0.01)),
    "original aspect within 3% of record measurements": Boolean(original && overall && isWithin(aspect(original), overall.Width / overall.Height, 0.03)),
  };
}

const detail = await getJson(`/v1/objects/${pinnedId}`);
const record = detail.json;
const original = await download(record.primaryImage, "output/original.jpg");
const small = await download(record.primaryImageSmall, "output/small.jpg");
const checks = verify(record, original, small);

const restricted = await getJson(`/v1/objects/${restrictedId}`);
const restrictedResult = verify(restricted.json, null, null);
const swap = (image) => image && { ...image, width: image.height, height: image.width };
const swappedResult = verify(record, swap(original), small);
const negativeControls = {
  "restricted record is rejected on licence and image checks": !restrictedResult["isPublicDomain is true"] && !restrictedResult["both image URLs are https on images.metmuseum.org"] && !restrictedResult["both download and decode as JPEG"],
  "width/height swapped original is rejected on both aspect checks": !swappedResult["small and original aspect within 1%"] && !swappedResult["original aspect within 3% of record measurements"],
};

// Observed behaviour, not part of the claim.
const search = async (query) => (await getJson(`/v1.1/search?${query}`)).json;
const total = async (query) => (await search(`${query}&limit=1`)).total;
const unfiltered = await total("q=sunflowers");
const isIgnored = async (parameter) => (await total(`q=sunflowers&${parameter}`)) === unfiltered;
const isNarrower = async (parameter) => (await total(`q=sunflowers&${parameter}`)) < unfiltered;

const missing = await getJson("/v1/objects/999999999");
const nonNumeric = await getJson("/v1/objects/abc");
const listed = await search("q=sunflowers&hasImages=false&limit=500");
const listedObject = await getJson(`/v1/objects/${listedButMissingId}`);
const restrictedSearch = await search("q=Autumn%20Rhythm&hasImages=true&limit=100");
const pastWindow = await search("limit=1&offset=10000");
const oldSearch = await getJson("/v1/search?q=sunflowers");
const unfollowed = await get(record.primaryImageSmall, { redirect: "manual" });
const badImage = await get(record.primaryImageSmall.replace(/[^/]+$/, "NOPE.jpg"));

const behaviour = {
  restricted: {
    status: restricted.status,
    isPublicDomain: restricted.json.isPublicDomain,
    primaryImage: restricted.json.primaryImage,
    primaryImageSmall: restricted.json.primaryImageSmall,
    listedByHasImagesTrue: restrictedSearch.objectIDs?.includes(restrictedId) ?? false,
  },
  wrongId: { status: missing.status, message: missing.json.message },
  nonNumericId: { status: nonNumeric.status, message: nonNumeric.json.message },
  searchListedId: { listed: listed.objectIDs.includes(listedButMissingId), status: listedObject.status, message: listedObject.json.message },
  silentlyIgnored: {
    "isPublicDomain=true": await isIgnored("isPublicDomain=true"),
    "isPublicDomain=false": await isIgnored("isPublicDomain=false"),
    "hasImage=true (misspelled)": await isIgnored("hasImage=true"),
    "hasImages=banana": await isIgnored("hasImages=banana"),
    "isHighlight=TRUE": await isIgnored("isHighlight=TRUE"),
    "departmentId=999": await isIgnored("departmentId=999"),
  },
  correctSpellingNarrows: { "hasImages=true": await isNarrower("hasImages=true"), "isHighlight=true": await isNarrower("isHighlight=true") },
  medium: { lowercaseTotal: await total("q=sunflowers&medium=paintings"), capitalisedHasResults: (await total("q=sunflowers&medium=Paintings")) > 0 },
  offset10000ObjectIds: pastWindow.objectIDs,
  retiredV1SearchStatus: oldSearch.status,
  imageWithoutFollowingRedirect: { status: unfollowed.status, bytes: unfollowed.body.length },
  badImagePathStatus: badImage.status,
  // Order varies between responses (seen: Glazing first and Overall first), so only the names are stable.
  measurementElements: record.measurements.map((m) => m.elementName).sort(),
  rateLimitHeaders: [...detail.headers.keys()].filter((name) => /ratelimit|retry-after/i.test(name)),
};

// Added after looking at the picture: the photograph has a dark surround around the canvas.
const [trimmedWidth, trimmedHeight] = execFileSync("magick", ["output/original.jpg", "-bordercolor", "black", "-border", "1", "-fuzz", "15%", "-trim", "-format", "%w %h", "info:"]).toString().split(" ").map(Number);
const overall = record.measurements.find((m) => m.elementName === "Overall").elementMeasurements;
behaviour.darkSurround = {
  trimRemovesOver3PercentOfWidth: trimmedWidth < original.width * 0.97,
  trimmedAspectWithin1PercentOfMeasurements: Math.abs(trimmedWidth / trimmedHeight / (overall.Width / overall.Height) - 1) <= 0.01,
};

const dimensions = { original: original && `${original.width}x${original.height}`, small: small && `${small.width}x${small.height}` };
writeFileSync("output/metrics.json", JSON.stringify({ checks, negativeControls, dimensions, behaviour }, null, 2) + "\n");
writeFileSync("output/record.json", JSON.stringify(record, null, 2) + "\n");
const failures = Object.entries({ ...checks, ...negativeControls }).filter(([, isOk]) => !isOk);
console.log(`requests made: ${requestCount}; bytes: original ${original?.bytes}, small ${small?.bytes}; failed checks: ${failures.length}; trimmed original ${trimmedWidth}x${trimmedHeight}`);
failures.forEach(([name]) => console.log(`KNOWN FAIL ${name}`));
