# Publishing a package

You need a `.swpkg` and a GitHub account. The package's id is `@scope/name`, and the scope is your GitHub name in lower
case. To use another one, such as an organisation's, say so in the pull request.

| To publish | Make the `.swpkg` with |
| --- | --- |
| Overlays, themes, operator panels, Blueprint templates | the StreamWeaver SDK: `npm run build` |
| A plugin | the plugin SDK: `dotnet publish` |
| Several packages that install together | `streamweaver-pack show.json` from the StreamWeaver SDK |

Before you submit it, install the file under **Extensions**, **Installed**, **Install / Import...**.

## Submit it

1. Put the file where everybody can download it over HTTPS and where it stays, such as a release on GitHub.
2. Fork this repository and add `packages/@scope/name/<version>/listing.json`:

   ```json
   {
     "$schema": "../../../../schema/listing.schema.json",
     "url": "https://github.com/you/overlays/releases/download/v1.0.0/you-overlays.swpkg",
     "sha256": "the SHA-256 the build printed",
     "summary": "One line for the catalogue.",
     "tags": ["chat", "goals"],
     "category": "overlays"
   }
   ```

3. Open a pull request. Its check downloads the file, reads it, and shows on the page of the run what the marketplace
   will say about it.

The name, description, license, needs and contents come from the package, so they are not repeated in the listing. To
change one of them, build a new version.

These are optional: `homepage`, `repository`, `issuesUrl`, `icon` and `screenshots` (pictures beside the listing), and
`reproducibleBuild`. Texts can be written once, or per language as `{ "en": "...", "de": "..." }`.

A package of a few kilobytes, such as Blueprint templates, can lie beside the listing. Write `"file": "name.swpkg"` in
place of `url` and `sha256`.

## What a package needs

The app installs what a package needs together with it. All of it has to be in the marketplace or come with StreamWeaver,
so submit missing packages in the same pull request. That goes for a complete setup as well: each of its packages has
a listing of its own.

## New versions

Add a folder for the new version and leave the old ones. A listed version always means the same file.

To withdraw a version, add `"yanked": true` to its listing. To point people to a successor, add `"deprecated"` with a
`reason`, `deprecatedAtUtc` and `successorId`.

## Packages you sell

The marketplace cannot read a file it cannot download, so you describe the package yourself:

```json
{
  "package": { "type": "overlay-theme", "name": "Neon Nights", "description": "...", "author": "You" },
  "purchaseUrl": "https://you.example/neon-nights",
  "priceHint": { "currency": "EUR", "amount": "9.99" }
}
```

People buy it on your page and install the file themselves.

## Rules

- Publish only what you made or may pass on, fonts, pictures and sounds included.
- The package does what its description says.
