/**
 * Writes the registry the app and the website read. With --recheck, every file is downloaded again and compared with
 * its hash.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { reportError, setOutput } from "./lib/actions.mjs";
import { listingFile } from "./lib/listings.mjs";
import { buildRegistry } from "./lib/registry.mjs";

const folder = "registry";
const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".json")) : [];
const previous = Object.fromEntries(files.map((name) => [name, JSON.parse(readFileSync(`${folder}/${name}`, "utf8"))]));

const { documents, failures } = await buildRegistry(".", { previous, recheck: process.argv.includes("--recheck") });

mkdirSync(folder, { recursive: true });
for (const name of files.filter((file) => documents[file] === undefined)) rmSync(`${folder}/${name}`);
for (const [name, document] of Object.entries(documents)) {
  writeFileSync(`${folder}/${name}`, `${JSON.stringify(document, null, 2)}\n`);
}
for (const { key, reason } of failures) reportError(`packages/${key}/${listingFile}`, reason);

const news = failures.filter(({ isNews }) => isNews).map(({ key, reason }) => ({ key, reason }));
setOutput("failures", news.length === 0 ? "" : JSON.stringify(news));
setOutput("left-out", failures.filter(({ isPublished }) => !isPublished).length);
console.log(`${Object.keys(documents).length} documents, ${failures.length} versions with a problem.`);
