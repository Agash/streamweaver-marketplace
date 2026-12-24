/** Orders versions as SemVer 2.0 does: a prerelease comes before its release, and numbers compare as numbers. */
export function compareVersions(one, other) {
  const [a, b] = [one, other].map(parse);
  for (let i = 0; i < 3; i++) {
    if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] - b.numbers[i];
  }
  if (a.pre.length === 0 || b.pre.length === 0) return b.pre.length - a.pre.length;
  for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
    const order = comparePart(a.pre[i], b.pre[i]);
    if (order !== 0) return order;
  }
  return a.pre.length - b.pre.length;
}

function parse(version) {
  const [, core, pre = ""] = /^([^-+]+)(?:-([^+]+))?/.exec(version);
  return { numbers: core.split(".").map(Number), pre: pre === "" ? [] : pre.split(".") };
}

function comparePart(one, other) {
  const [a, b] = [one, other].map((part) => (/^\d+$/.test(part) ? Number(part) : undefined));
  if (a !== undefined && b !== undefined) return a - b;
  if (a !== undefined) return -1;
  if (b !== undefined) return 1;
  return one < other ? -1 : one > other ? 1 : 0;
}
