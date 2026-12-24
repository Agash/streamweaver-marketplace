/** Builds what the app and the website read from the listings and the package files behind them. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { download, reach } from "./download.mjs";
import { listedVersions, readCatalog, readListing } from "./listings.mjs";
import { manifestOf, readPackageFile } from "./packageFile.mjs";
import { compareVersions } from "./versions.mjs";

const rawRoot = "https://raw.githubusercontent.com/Agash/streamweaver-marketplace/main";

/** Listing fields that go to the registry the way the author wrote them. */
const storeFields = ["summary", "tags", "category", "homepage", "repository", "issuesUrl", "reproducibleBuild", "yanked", "deprecated", "purchaseUrl", "priceHint"];

export const servers = { download, reach };

/**
 * Reads a listed version and the file behind it.
 *
 * @param known The version as it was published before. Its file is not downloaded again while the hash is the same.
 */
export async function readVersion({ id, version, key, folder, listing }, { catalog, known, net = servers }) {
  const own = (file) => `${rawRoot}/packages/${key}/${encodeURIComponent(file)}`;
  const { manifest, contents, artifact } = await readFile();
  if (manifest.id !== id || manifest.version !== version) {
    throw new Error(`The package is ${manifest.id} ${manifest.version}, but it is listed as ${id} ${version}.`);
  }
  return withoutAbsent({
    ...manifest,
    ...Object.fromEntries(storeFields.map((field) => [field, listing[field]])),
    verified: catalog.scopes[id.split("/")[0]]?.verified,
    icon: listing.icon === undefined ? undefined : own(listing.icon),
    screenshots: listing.screenshots?.map(own),
    artifact,
    contents,
  });

  async function readFile() {
    if (listing.package !== undefined) {
      await net.reach(listing.purchaseUrl);
      return { manifest: { ...listing.package, id, version } };
    }
    if (known?.artifact !== undefined && (listing.sha256 === undefined || known.artifact.sha256 === listing.sha256)) {
      return { manifest: manifestOf(known), contents: known.contents, artifact: { ...known.artifact, url: listing.url ?? own(listing.file) } };
    }
    const bytes = listing.file === undefined ? await net.download(listing.url) : readFileSync(path.join(folder, listing.file));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (listing.sha256 !== undefined && listing.sha256 !== sha256) {
      throw new Error(`The file at ${listing.url} has the SHA-256 ${sha256}, not ${listing.sha256}.`);
    }
    const read = readPackageFile(bytes);
    // A complete setup has no file of its own in the registry: the app installs its parts.
    if (read.manifest.type === "show") return read;
    return { ...read, artifact: { url: listing.url ?? own(listing.file), sha256, sizeBytes: bytes.length } };
  }
}

/** The packages a version needs that neither the marketplace nor the app has. */
export function missingNeeds(manifest, ids, catalog) {
  return (manifest.requires?.packages ?? [])
    .filter((need) => need.optional !== true && !ids.has(need.id) && !catalog.shippedWithApp.includes(need.id))
    .map((need) => need.id);
}

/**
 * Builds the registry.
 *
 * @param previous The published registry: file name to document.
 * @param recheck Whether every file is downloaded again and compared with its hash.
 * @returns The documents, and what could not be read. A version that was published before stays in the registry with
 *   the reason, so people who have it are told; a new one is left out.
 */
export async function buildRegistry(root, { previous = {}, recheck = false, net = servers, now = new Date() } = {}) {
  const catalog = readCatalog(root);
  const published = publishedVersions(previous);
  const failures = [];
  const versions = [];
  for (const key of listedVersions(root)) {
    const known = published.get(key);
    try {
      const listed = readListing(root, key);
      // The file of a withdrawn version may be gone; what was read from it stays.
      const isKnownGood = listed.listing.yanked === true || (!recheck && known?.verificationFailureReason === undefined);
      versions.push(await readVersion(listed, { catalog, net, known: isKnownGood ? known : undefined }));
    } catch (error) {
      failures.push({
        key,
        reason: error.message,
        isPublished: known !== undefined,
        isNews: known !== undefined && known.verificationFailureReason === undefined,
      });
      if (known !== undefined) versions.push({ ...known, verificationFailureReason: error.message });
    }
  }

  const byType = Map.groupBy(versions, ({ type }) => type);
  const types = [...byType.keys()].toSorted();
  const generatedAtUtc = now.toISOString();
  const documents = {
    "index.json": withoutAbsent({
      schemaVersion: 1,
      generatedAtUtc,
      shards: Object.fromEntries(types.map((type) => [type, `registry/${type}.json`])),
      featured: catalog.featured.filter((id) => versions.some((version) => version.id === id)),
      starterPack: catalog.starterPack,
    }),
  };
  for (const type of types) {
    const byId = Map.groupBy(byType.get(type), ({ id }) => id);
    documents[`${type}.json`] = {
      schemaVersion: 1,
      type,
      generatedAtUtc,
      packages: [...byId].map(([id, all]) => ({
        id,
        latestVersion: all.filter(isOffered).map(({ version }) => version).toSorted(compareVersions).at(-1) ?? "",
        versions: Object.fromEntries(all.toSorted((one, other) => compareVersions(one.version, other.version)).map((version) => [version.version, version])),
      })),
    };
  }
  return { documents: keepUnchanged(documents, previous), failures };
}

function isOffered({ yanked, verificationFailureReason }) {
  return yanked !== true && verificationFailureReason === undefined;
}

/** A document that says the same as before stays the same, with its time, so nothing is committed for it. */
function keepUnchanged(documents, previous) {
  const content = ({ generatedAtUtc: _, ...rest } = {}) => JSON.stringify(rest);
  return Object.fromEntries(
    Object.entries(documents).map(([name, document]) => [name, content(document) === content(previous[name]) ? previous[name] : document]),
  );
}

function publishedVersions(documents) {
  return new Map(
    Object.values(documents)
      .flatMap((document) => document.packages ?? [])
      .flatMap(({ id, versions }) => Object.entries(versions).map(([version, manifest]) => [`${id}/${version}`, manifest])),
  );
}

function withoutAbsent(value) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}
