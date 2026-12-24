/**
 * Checks the versions a pull request adds or changes, by reading the package files behind them.
 *
 * BASE_SHA is the commit the pull request starts from; without it every version is checked. AUTHOR is who opened it.
 */
import { execFileSync } from "node:child_process";
import { reportError, summarize } from "./lib/actions.mjs";
import { listedVersions, listingFile, readCatalog, readListing } from "./lib/listings.mjs";
import { missingNeeds, readVersion } from "./lib/registry.mjs";
import { changedFile, refusal } from "./lib/rules.mjs";

const { BASE_SHA: base, AUTHOR: author } = process.env;
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

const catalog = readCatalog(".");
const listed = listedVersions(".");
const ids = new Set(listed.map((key) => key.slice(0, key.lastIndexOf("/"))));
const changed = base
  ? new Set(git("diff", "--name-only", "--no-renames", "-z", `${base}...HEAD`, "--", "packages").split("\0").filter(Boolean).map((file) => file.split("/").slice(1, 4).join("/")))
  : new Set(listed);

let failed = 0;
for (const key of [...changed].toSorted()) {
  const file = `packages/${key}/${listingFile}`;
  try {
    const before = base ? fileAt(base, file) : undefined;
    const refused = refusal({ key, author, catalog, before, isListed: listed.includes(key) });
    if (refused !== undefined) throw new Error(refused);
    const listing = readListing(".", key);
    const replaced = changedFile(before, listing.listing);
    if (replaced !== undefined) throw new Error(replaced);
    const version = await readVersion(listing, { catalog });
    const missing = missingNeeds(version, ids, catalog);
    if (missing.length > 0) throw new Error(`It needs ${missing.join(", ")}, which the marketplace does not have. Submit them as well.`);
    summarize(key.replaceAll(/[^\w@./-]/g, ""), version);
    console.log(`ok ${JSON.stringify(key)}`);
  } catch (error) {
    reportError(file, error.message);
    failed++;
  }
}
console.log(`${changed.size} checked, ${failed} refused.`);
process.exitCode = failed > 0 ? 1 : 0;

function fileAt(commit, file) {
  try {
    return JSON.parse(git("show", `${commit}:${file}`));
  } catch {
    // Not there before: the version is new.
    return undefined;
  }
}
