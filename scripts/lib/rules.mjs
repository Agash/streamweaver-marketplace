/** Who may list what, and what may change once it is listed. */

/** Why a change to a version is refused; undefined when it is fine. */
export function refusal({ key, author, catalog, before, isListed }) {
  if (!/^@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*\/\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(key)) {
    return `A version is listed in packages/@scope/name/<version>/.`;
  }
  const scope = key.split("/")[0];
  if (author !== undefined && !mayPublish(scope, author, catalog)) {
    return `${scope} is not the scope of ${author}. Use your GitHub name, or ask in the pull request to add an organisation.`;
  }
  if (before !== undefined && !isListed) {
    return "A listed version stays, because people have it installed. Withdraw it with \"yanked\": true.";
  }
  return undefined;
}

function mayPublish(scope, author, catalog) {
  const login = author.toLowerCase();
  const owners = catalog.scopes[scope]?.owners;
  return catalog.maintainers.some((name) => name.toLowerCase() === login)
    || (owners === undefined ? scope === `@${login}` : owners.some((name) => name.toLowerCase() === login));
}

/** Why a changed listing is refused; a version always means the same file. */
export function changedFile(before, listing) {
  if (before === undefined) return undefined;
  const same = before.sha256 === listing.sha256 && before.file === listing.file;
  return same ? undefined : "A listed version keeps its file. Submit a new version instead.";
}
