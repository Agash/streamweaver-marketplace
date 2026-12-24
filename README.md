# StreamWeaver Marketplace

Plugins, overlays, themes, operator panels, Blueprint templates and complete setups for StreamWeaver. The app shows them
under **Extensions**, **Browse**, and there is a [website](https://agash.github.io/streamweaver-marketplace/).

This repository holds one small file per published version, which says where the package is and which hash it has. The
packages stay where their authors put them. When a version is submitted, the marketplace downloads its `.swpkg` once and
reads the rest from it: the name in every language, what it needs, and what is inside. So the listing always says what
the file says, and people see it before they download anything.

To publish something of yours, read [CONTRIBUTING.md](CONTRIBUTING.md).

## What is where

| | |
| --- | --- |
| `packages/@scope/name/<version>/listing.json` | A published version, written by its author |
| `catalog.json` | What the maintainers decide: owners of scopes, featured packages |
| `schema/` | The JSON schemas of both, and of the manifest in a package |
| `registry/` | What the app and the website read. Built by the workflow, never edited by hand |
| `scripts/` | Checks a pull request (`npm run check`) and builds the registry (`npm run publish-registry`) |
| `site/` | The website |

## How far to trust it

- The app compares every download with the hash that was checked, and refuses a file that differs.
- Once a day every file is downloaded again. A version whose file is gone or changed is no longer offered.
- A package is read to list it, and nothing in it runs here. Nobody reviews its code.
- A plugin runs as a program on the user's computer. The app shows the permissions it asks for before installing it.
- **Verified** means that the maintainers know who owns the scope. It says nothing about the code.

Treat a package like any other program from the internet: install it if you trust its author.

## License

The listings are under the MIT license. Every package has its own.
