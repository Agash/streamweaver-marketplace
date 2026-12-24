/** The files authors write: `packages/@scope/name/<version>/listing.json`. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { check } from "./schemas.mjs";

export const listingFile = "listing.json";

/** The folders of all listed versions, as `@scope/name/1.0.0`. */
export function listedVersions(root) {
  const packages = path.join(root, "packages");
  if (!existsSync(packages)) return [];
  const folders = (directory) =>
    readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).toSorted();
  return folders(packages).flatMap((scope) =>
    folders(path.join(packages, scope)).flatMap((name) =>
      folders(path.join(packages, scope, name)).map((version) => `${scope}/${name}/${version}`),
    ),
  );
}

/** Reads one listing. The folder says which package and version it is. */
export function readListing(root, key) {
  const [scope, name, version] = key.split("/");
  const folder = path.join(root, "packages", scope, name, version);
  const file = `packages/${key}/${listingFile}`;
  if (!existsSync(path.join(folder, listingFile))) throw new Error(`${file} is missing.`);
  const listing = JSON.parse(readFileSync(path.join(folder, listingFile), "utf8"));
  check("listing", listing, file);
  for (const own of [listing.file, listing.icon, ...(listing.screenshots ?? [])]) {
    if (own !== undefined && !existsSync(path.join(folder, own))) throw new Error(`${file} names "${own}", which is not beside it.`);
  }
  return { key, id: `${scope}/${name}`, version, folder, listing };
}

/** What the maintainers decide: whose scopes are whose, what is featured, what comes with the app. */
export function readCatalog(root) {
  const catalog = JSON.parse(readFileSync(path.join(root, "catalog.json"), "utf8"));
  check("catalog", catalog, "catalog.json");
  return catalog;
}
