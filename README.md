# openmixer-www

The website and documentation of openmixer, a software mixing console for Linux. It holds the
operator manual and FAQ, how the console is built, and the reference for its REST interface
and code, all generated from the openmixer sources so they never drift from the console.

- The manual and FAQ: install, hardware, administration and troubleshooting, written for the person running the desk.
- A generated REST reference: every entity the console serves, with the paths and fields it really has.
- A generated API reference for the code, and an explanation of how the console is put together.
- Every feature is labelled by how far it has been proven: driven on the rig, measured in audio, or still landing.
- Plain static files, no server behind it. Licence: GPL-3.0-or-later, as openmixer.

## Read it

The site is live at <https://open-mixer.github.io/>: start at Features, then the manual under
Docs.

## Where the documentation comes from

The manual, the FAQ and the architecture pages are written in the openmixer repository and
rendered by its own website build, the same one a console serves offline. This site does not
read that repository: the pages are built once, packed, and attached to a public release of this
repository, and `deploy/docs-tree.production.txt` pins that release (staging and devel have a pin each beside it) by its sha256. The site's build
downloads exactly that file, so every input of a build is public and a build today equals a
build next month. `deploy/public-docs.txt` is the one list of the pages that are published; a
tree built from another list is refused. To publish new docs, build a tree, attach it to a
release and change the pin in a pull request: [BUILDING.md](BUILDING.md) has the steps.

## Install

The site itself is not installed. The OpenMixer tools that openmixer builds on are, from our
packages.

Fedora:

```
sudo dnf install https://www.openmixer.org/rpm/openmixer-release.noarch.rpm
sudo dnf install plugin-hostd omx-clap-host
```

Debian and Raspberry Pi OS:

```
curl -fsSLO https://www.openmixer.org/deb/openmixer-release.deb && sudo apt install ./openmixer-release.deb
sudo apt update && sudo apt install plugin-hostd omx-clap-host
```

Building from source: see [BUILDING.md](BUILDING.md).
