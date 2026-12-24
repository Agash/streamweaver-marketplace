/**
 * Reads what a `.swpkg` says about itself. The file is only read, in memory: nothing is unpacked to disk and nothing
 * in it runs.
 */
import { unzipSync } from "fflate";
import { check } from "./schemas.mjs";

/** The largest text file read out of a package, and the most that is read altogether. */
const maxEntryBytes = 8 * 1024 * 1024;
const maxReadBytes = 64 * 1024 * 1024;

const manifestFields = [
  "id",
  "type",
  "version",
  "name",
  "description",
  "author",
  "license",
  "hostVersionRange",
  "platforms",
  "requires",
  "recommends",
  "conflicts",
];

/** Reads the manifest of a package, and what is in it for people to see before they install it. */
export function readPackageFile(bytes) {
  const texts = readTexts(bytes);
  const manifest = parse(texts, "manifest.json");
  if (manifest === undefined) throw new Error("The file has no manifest.json at its root. Is it a .swpkg?");
  check("manifest", manifest, "manifest.json");
  return {
    manifest: manifestOf(manifest),
    // A complete setup consists of other packages, which are listed themselves.
    contents: manifest.type === "show" ? undefined : readContents(manifest, texts),
  };
}

/** The fields every package has, without what the marketplace or the type of package adds. */
export function manifestOf(document) {
  return Object.fromEntries(manifestFields.filter((key) => document[key] !== undefined).map((key) => [key, document[key]]));
}

function readContents(manifest, texts) {
  const names = [...texts.keys()].toSorted();
  return {
    components: (manifest.components ?? []).map((component) => component.displayName ?? component.id),
    themes: (manifest.themes ?? []).map((theme) => theme.displayName ?? theme.themeId),
    overlays: names
      .filter((name) => /^preset-templates\/[^/]+\/preset\.manifest\.json$/.test(name))
      .map((name) => parse(texts, name).name),
    blueprintTemplates: names.filter((name) => /^blueprints\/.+\.json$/.test(name)).map((name) => {
      const file = parse(texts, name);
      const title = (file.pack ?? file.template)?.title;
      if (title === undefined) throw new Error(`${name} is no Blueprint template.`);
      return title;
    }),
    capabilities: manifest.type === "plugin" ? (manifest.capabilities ?? []) : [],
  };
}

function readTexts(bytes) {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (name !== "manifest.json" && !/^(preset-templates\/[^/]+\/preset\.manifest|blueprints\/.+)\.json$/.test(name)) return false;
      total += originalSize;
      if (originalSize > maxEntryBytes || total > maxReadBytes) throw new Error(`${name} is too large.`);
      return true;
    },
  });
  return new Map(Object.entries(files).map(([name, content]) => [name, new TextDecoder().decode(content)]));
}

function parse(texts, name) {
  const text = texts.get(name);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} is no valid JSON.`, { cause: error });
  }
}
