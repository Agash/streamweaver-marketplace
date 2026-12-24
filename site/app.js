/** The website of the marketplace: shows what the app reads, with links that open the app. */

const kinds = {
  show: "Complete setups",
  "overlay-preset": "Overlays",
  "overlay-component": "Overlay components",
  "overlay-component-static": "HTML components",
  "overlay-theme": "Themes",
  "operator-panel": "Operator panels",
  template: "Blueprint templates",
  plugin: "Plugins",
  "speech-voice": "Voices",
};

const contentNames = { overlays: "Overlays", components: "Components", themes: "Themes", blueprintTemplates: "Blueprint templates" };

const search = document.querySelector("#search");
const types = document.querySelector("#types");
const verified = document.querySelector("#verified");
const message = document.querySelector("#message");
const list = document.querySelector("#packages");

let packages = [];
let chosen;

/** A text in the visitor's language: the exact one, then its script or language, then English. */
function text(value) {
  if (value === undefined || value === null || typeof value === "string") return value ?? "";
  const byName = new Map(Object.entries(value).map(([name, entry]) => [name.toLowerCase(), entry]));
  for (const wanted of navigator.languages) {
    const { language, script } = new Intl.Locale(wanted).maximize();
    for (const name of [wanted, `${language}-${script}`, language]) {
      const found = byName.get(name.toLowerCase());
      if (found) return found;
    }
    if (language === "pt" && byName.has("pt-br")) return byName.get("pt-br");
  }
  return value.en ?? "";
}

function element(name, properties = {}, ...children) {
  const created = Object.assign(document.createElement(name), properties);
  created.append(...children.filter((child) => child !== undefined));
  return created;
}

function matches(item) {
  if (chosen !== undefined && item.type !== chosen) return false;
  if (verified.checked && !item.verified) return false;
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  const inside = [item.id, text(item.name), text(item.summary), text(item.description), item.author, ...(item.tags ?? []), ...namesIn(item)].join(" ").toLowerCase();
  return words.every((word) => inside.includes(word));
}

function namesIn(item) {
  return Object.keys(contentNames).flatMap((key) => (item.contents?.[key] ?? []).map(text));
}

function card(item) {
  const address = new URLSearchParams({ id: item.id, version: item.version });
  return element(
    "li",
    {},
    item.icon === undefined ? undefined : element("img", { src: item.icon, alt: "", loading: "lazy" }),
    element("h2", {}, text(item.name)),
    element("p", { className: "by" }, [kinds[item.type] ?? item.type, item.version, item.author].filter(Boolean).join(", "), item.verified ? element("span", { className: "verified" }, "Verified") : undefined),
    element("p", {}, text(item.summary) || text(item.description)),
    item.deprecated === undefined ? undefined : element("p", { className: "notice" }, text(item.deprecated.reason)),
    details(item),
    item.purchaseUrl === undefined
      ? element("a", { className: "action", href: `streamweaver://install?${address}` }, "Install in StreamWeaver")
      : element("a", { className: "action", href: item.purchaseUrl, rel: "noopener" }, item.priceHint === undefined ? "Buy from the author" : `Buy from the author, about ${item.priceHint.amount} ${item.priceHint.currency}`),
  );
}

function details(item) {
  const rows = Object.entries(contentNames)
    .map(([key, name]) => [name, (item.contents?.[key] ?? []).map(text)])
    .concat([[item.type === "show" ? "Installs" : "Needs", (item.requires?.packages ?? []).map(({ id }) => nameOf(id))], ["Connects to", (item.requires?.providers ?? []).map(({ id }) => id)]])
    .filter(([, names]) => names.length > 0);
  if (item.license) rows.push(["License", [item.license]]);
  if (rows.length === 0) return undefined;
  return element(
    "details",
    {},
    element("summary", {}, "What is in it"),
    element("dl", {}, ...rows.flatMap(([name, names]) => [element("dt", {}, name), element("dd", {}, names.join(", "))])),
    element("p", { className: "id" }, item.id),
  );
}

function nameOf(id) {
  const found = packages.find((item) => item.id === id);
  return found === undefined ? id : text(found.name);
}

function render() {
  const present = Object.keys(kinds).filter((type) => packages.some((item) => item.type === type));
  types.replaceChildren(
    ...[undefined, ...present].map((type) => {
      const button = element("button", { type: "button", onclick: () => { chosen = type; render(); } }, type === undefined ? "Everything" : kinds[type]);
      button.setAttribute("aria-pressed", String(type === chosen));
      return button;
    }),
  );
  const found = packages.filter(matches);
  message.textContent = packages.length === 0 ? "Nothing has been published yet." : found.length === 0 ? "Nothing matches. Try fewer words or another kind." : "";
  list.replaceChildren(...found.map(card));
}

async function read(file) {
  const response = await fetch(file, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${file} answered ${response.status}`);
  return response.json();
}

try {
  const index = await read("registry/index.json");
  const shards = await Promise.all(Object.values(index.shards).map(read));
  const place = (id) => (index.featured.includes(id) ? index.featured.indexOf(id) : Infinity);
  packages = shards
    .flatMap((shard) => shard.packages)
    .filter((entry) => entry.latestVersion !== "")
    .map((entry) => entry.versions[entry.latestVersion])
    .toSorted((one, other) => (place(one.id) === place(other.id) ? text(one.name).localeCompare(text(other.name)) : place(one.id) - place(other.id)));
  render();
} catch (error) {
  console.error(error);
  message.textContent = "The list could not be loaded. Reload the page to try again.";
}
for (const control of [search, verified]) control.addEventListener("input", render);
