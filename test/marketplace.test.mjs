import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { readPackageFile } from "../scripts/lib/packageFile.mjs";
import { buildRegistry, missingNeeds } from "../scripts/lib/registry.mjs";
import { changedFile, refusal } from "../scripts/lib/rules.mjs";
import { compareVersions } from "../scripts/lib/versions.mjs";

const catalog = {
  maintainers: ["Boss"],
  scopes: { "@org": { owners: ["Ann"], verified: true } },
  shippedWithApp: ["@app/builtins"],
  featured: ["@me/kit", "@me/gone"],
};

const kit = (version = "1.0.0", more = {}) => ({ id: "@me/kit", type: "overlay-component", version, name: "Kit", ...more });

function pack(manifest, files = {}) {
  const entries = { "manifest.json": manifest, ...files };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, strToU8(JSON.stringify(value))]))));
}

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** A marketplace with listings by key, and a net that serves files by address. */
function marketplace(t, listings, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "marketplace-"));
  t.after(() => fs.rmSync(root, { recursive: true }));
  fs.writeFileSync(path.join(root, "catalog.json"), JSON.stringify(catalog));
  const list = (key, listing) => {
    const folder = path.join(root, "packages", key);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "listing.json"), JSON.stringify(listing));
    return folder;
  };
  for (const [key, listing] of Object.entries(listings)) list(key, listing);
  const downloads = [];
  const net = {
    download: async (url) => {
      downloads.push(url);
      if (files[url] === undefined) throw new Error(`${url} answered 404.`);
      return files[url];
    },
    reach: async () => {},
  };
  return { root, net, files, downloads, list, build: (options) => buildRegistry(root, { net, ...options }) };
}

const listing = (bytes, url = "https://me.test/kit.swpkg") => ({ url, sha256: hash(bytes) });

test("the listing is read from the package file", async (t) => {
  const bytes = pack(
    kit("1.0.0", {
      requires: { packages: [{ id: "@them/theme" }] },
      components: [{ id: "kit.clock", displayName: { en: "Clock", de: "Uhr" }, traits: [] }, { id: "kit.plain" }],
      themes: [{ themeId: "kit.dark", displayName: "Dark" }],
    }),
    {
      "preset-templates/live/preset.manifest.json": { presetId: "live", name: "Live" },
      "blueprints/a.json": { pack: { title: { en: "Commands" } } },
      "blueprints/deep/b.json": { template: { title: "One" } },
      "components/kit.clock/other.json": { ignored: true },
    },
  );
  const { build } = marketplace(t, { "@me/kit/1.0.0": { ...listing(bytes), summary: "A kit", tags: ["clock"] } }, { "https://me.test/kit.swpkg": bytes });

  const { documents, failures } = await build();

  assert.deepEqual(failures, []);
  assert.deepEqual(documents["index.json"].shards, { "overlay-component": "registry/overlay-component.json" });
  assert.deepEqual(documents["index.json"].featured, ["@me/kit"]);
  const [entry] = documents["overlay-component.json"].packages;
  assert.equal(entry.latestVersion, "1.0.0");
  assert.deepEqual(entry.versions["1.0.0"], {
    ...kit(),
    requires: { packages: [{ id: "@them/theme" }] },
    summary: "A kit",
    tags: ["clock"],
    artifact: { url: "https://me.test/kit.swpkg", sha256: hash(bytes), sizeBytes: bytes.length },
    contents: {
      components: [{ en: "Clock", de: "Uhr" }, "kit.plain"],
      themes: ["Dark"],
      overlays: ["Live"],
      blueprintTemplates: [{ en: "Commands" }, "One"],
      capabilities: [],
    },
  });
});

test("a plugin's capabilities are listed", () => {
  const { contents } = readPackageFile(pack(kit("1.0.0", { type: "plugin", capabilities: ["chat.post"] })));
  assert.deepEqual(contents.capabilities, ["chat.post"]);
});

test("a complete setup is listed without a file of its own", async (t) => {
  const bytes = pack({ ...kit(), type: "show", requires: { packages: [{ id: "@me/part" }] } });
  const { build } = marketplace(t, { "@me/kit/1.0.0": listing(bytes) }, { "https://me.test/kit.swpkg": bytes });

  const { documents } = await build();

  const version = documents["show.json"].packages[0].versions["1.0.0"];
  assert.equal(version.artifact, undefined);
  assert.equal(version.contents, undefined);
  assert.deepEqual(version.requires.packages, [{ id: "@me/part" }]);
});

test("a file beside the listing is served from the repository", async (t) => {
  const { list, build } = marketplace(t, {});
  const bytes = pack(kit());
  fs.writeFileSync(path.join(list("@me/kit/1.0.0", { file: "kit.swpkg" }), "kit.swpkg"), bytes);

  const { documents } = await build();

  const { artifact } = documents["overlay-component.json"].packages[0].versions["1.0.0"];
  assert.match(artifact.url, /^https:\/\/raw\.githubusercontent\.com\/.+\/packages\/@me\/kit\/1\.0\.0\/kit\.swpkg$/);
  assert.equal(artifact.sha256, hash(bytes));
});

test("a sold package says itself what it is", async (t) => {
  const { build } = marketplace(t, {
    "@org/kit/1.0.0": { package: { type: "plugin", name: "Kit" }, purchaseUrl: "https://org.test/buy", priceHint: { currency: "EUR", amount: "5.00" } },
  });

  const { documents } = await build();

  const version = documents["plugin.json"].packages[0].versions["1.0.0"];
  assert.equal(version.id, "@org/kit");
  assert.equal(version.verified, true);
  assert.equal(version.artifact, undefined);
  assert.equal(version.purchaseUrl, "https://org.test/buy");
});

test("a published file is not downloaded again until it is rechecked", async (t) => {
  const bytes = pack(kit());
  const { build, list, downloads } = marketplace(t, { "@me/kit/1.0.0": { ...listing(bytes), summary: "Old" } }, { "https://me.test/kit.swpkg": bytes });
  const first = await build();
  list("@me/kit/1.0.0", { ...listing(bytes), tags: ["new"] });

  const second = await build({ previous: first.documents });

  assert.equal(downloads.length, 1);
  const version = second.documents["overlay-component.json"].packages[0].versions["1.0.0"];
  assert.deepEqual([version.summary, version.tags], [undefined, ["new"]]);
  await build({ previous: second.documents, recheck: true });
  assert.equal(downloads.length, 2);
});

test("a registry that says the same keeps its time", async (t) => {
  const bytes = pack(kit());
  const { build } = marketplace(t, { "@me/kit/1.0.0": listing(bytes) }, { "https://me.test/kit.swpkg": bytes });
  const first = await build({ now: new Date(0) });

  const second = await build({ previous: JSON.parse(JSON.stringify(first.documents)), recheck: true, now: new Date(1000) });

  assert.deepEqual(second.documents, first.documents);
});

test("a published file that changed is no longer offered, and comes back when it is right again", async (t) => {
  const bytes = pack(kit());
  const { build, files } = marketplace(t, { "@me/kit/1.0.0": listing(bytes) }, { "https://me.test/kit.swpkg": bytes });
  const first = await build();
  files["https://me.test/kit.swpkg"] = pack(kit("1.0.0", { name: "Swapped" }));

  const second = await build({ previous: first.documents, recheck: true });
  const third = await build({ previous: second.documents, recheck: true });
  files["https://me.test/kit.swpkg"] = bytes;
  const fourth = await build({ previous: third.documents });

  const [entry] = second.documents["overlay-component.json"].packages;
  assert.equal(entry.latestVersion, "");
  assert.equal(entry.versions["1.0.0"].name, "Kit");
  assert.match(entry.versions["1.0.0"].verificationFailureReason, /has the SHA-256/);
  assert.deepEqual([second, third].map(({ failures }) => failures.map(({ isNews }) => isNews)), [[true], [false]]);
  assert.equal(fourth.documents["overlay-component.json"].packages[0].latestVersion, "1.0.0");
});

test("a withdrawn version stays listed when its file is gone", async (t) => {
  const bytes = pack(kit());
  const { build, files, list } = marketplace(t, { "@me/kit/1.0.0": listing(bytes) }, { "https://me.test/kit.swpkg": bytes });
  const first = await build();
  delete files["https://me.test/kit.swpkg"];
  list("@me/kit/1.0.0", { ...listing(bytes), yanked: true });

  const { documents, failures } = await build({ previous: first.documents, recheck: true });

  assert.deepEqual(failures, []);
  const [entry] = documents["overlay-component.json"].packages;
  assert.equal(entry.versions["1.0.0"].yanked, true);
  assert.equal(entry.latestVersion, "");
});

test("a new version that is wrong is left out and the others are published", async (t) => {
  const good = pack(kit());
  const { build } = marketplace(
    t,
    { "@me/kit/1.0.0": listing(good), "@me/kit/2.0.0": listing(good), "@me/bad/1.0.0": listing(good, "https://me.test/none") },
    { "https://me.test/kit.swpkg": good },
  );

  const { documents, failures } = await build();

  assert.deepEqual(Object.keys(documents["overlay-component.json"].packages[0].versions), ["1.0.0"]);
  assert.match(failures.find(({ key }) => key === "@me/kit/2.0.0").reason, /is @me\/kit 1\.0\.0, but it is listed as @me\/kit 2\.0\.0/);
  assert.match(failures.find(({ key }) => key === "@me/bad/1.0.0").reason, /404/);
});

for (const [problem, value, message] of [
  ["an unknown field", { url: "https://a.test/a", sha256: "0".repeat(64), name: "x" }, /"name"/],
  ["no file", { summary: "x" }, /oneOf|exactly one/],
  ["a hash that is missing", { url: "https://a.test/a" }, /sha256/],
  ["an address without https", { url: "http://a.test/a", sha256: "0".repeat(64) }, /https/],
  ["a picture that is not there", { url: "https://a.test/a", sha256: "0".repeat(64), icon: "icon.png" }, /not beside it/],
]) {
  test(`a listing with ${problem} is refused`, async (t) => {
    const { build } = marketplace(t, { "@me/kit/1.0.0": value });
    const { failures } = await build();
    assert.match(failures[0].reason, message);
  });
}

test("a file without a manifest and one with a wrong manifest are refused", () => {
  assert.throws(() => readPackageFile(Buffer.from(zipSync({ "a.txt": strToU8("x") }))), /no manifest\.json/);
  assert.throws(() => readPackageFile(pack({ ...kit(), type: "game" })), /\/type/);
});

test("needs that nobody has are named", () => {
  const manifest = { requires: { packages: [{ id: "@a/here" }, { id: "@a/gone" }, { id: "@a/maybe", optional: true }, { id: "@app/builtins" }] } };
  assert.deepEqual(missingNeeds(manifest, new Set(["@a/here"]), catalog), ["@a/gone"]);
});

test("only the owner of a scope lists packages in it", () => {
  const may = (scope, author) => refusal({ key: `${scope}/kit/1.0.0`, author, catalog, isListed: true }) === undefined;
  assert.deepEqual(
    [may("@me", "Me"), may("@me", "Other"), may("@org", "ann"), may("@org", "Org"), may("@org", "boss")],
    [true, false, true, false, true],
  );
});

test("a listed version stays and keeps its file", () => {
  const before = listing(pack(kit()));
  const rules = { key: "@me/kit/1.0.0", author: "me", catalog, before };
  assert.match(refusal({ ...rules, isListed: false }), /yanked/);
  assert.equal(refusal({ ...rules, isListed: true }), undefined);
  assert.equal(changedFile(before, { ...before, yanked: true }), undefined);
  assert.match(changedFile(before, { ...before, sha256: "0".repeat(64) }), /new version/);
});

test("versions are ordered as SemVer does", () => {
  const ordered = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.2.0", "1.10.0"];
  assert.deepEqual(ordered.toReversed().toSorted(compareVersions), ordered);
});
