# SPDX-License-Identifier: GPL-3.0-or-later
# openmixer-manual: the console's offline manual, the static site the console serves at /help/.
#
# The design is openmixer's public-manual-layer spec (§4, rulings R2, R3, R6): /help/ is built ONCE, outside the
# console's RPM, and shipped as this noarch package, which the devel-wave chain builds and promotes devel -> staging
# -> production as the same bytes. It carries public pages only. Until the last page has moved into layers/manual,
# the tree is the console site's build (it extends this repository's layer) made for the /help/ mount on the machine
# that holds the private checkout, by the docs-trees playbook of the operations repository
# (scripts/build-docs-tree.mjs --emit with DOCS_MOUNT=help), attached to a help-<revision> release of this
# repository and pinned in deploy/help-tree.txt by its sha256. This spec fetches that tree and checks it: %%build
# renders nothing, so the package build needs no Node, no heap and no per-arch build.
#
# Built by Open-Mixer/.github's shared build-rpm workflow (.github/workflows/release.yml), from `git archive` of the
# tagged tree: Source0 is the whole repository. The network is used in %%build (the pinned tree).
Name:           openmixer-manual
# The layer's version (layers/manual/package.json); %%build refuses the two disagreeing.
Version:        0.1.0
Release:        1%{?dist}
# Epoch 1: until this package, openmixer-manual was a subpackage of the console's own spec and reached 0.2.x; without
# the epoch this 0.1.0 would rank older and never replace it.
Epoch:          1
Summary:        The OpenMixer manual, readable on the console without internet
License:        GPL-3.0-or-later
URL:            https://github.com/Open-Mixer/openmixer-www
Source0:        %{name}-%{version}.tar.gz
BuildArch:      noarch
BuildRequires:  curl
BuildRequires:  tar
BuildRequires:  coreutils
BuildRequires:  gawk
# No Requires: a static tree. The console's SERVER serves it from %%{_datadir}/openmixer/manual (not nginx), so
# there is no docroot to label and no port to open.

%description
The OpenMixer manual, installed so the console can show it itself at /help. A live
desk is often offline at the gig, and the help button of every control opens the
matching page of this manual instead of a website. Without it /help is empty, so a
desk with an operator in front of it should have it.

%prep
%autosetup -n %{name}-%{version}

%build
layer=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' layers/manual/package.json)
[ "$layer" = "%{version}" ] || { echo "openmixer-manual: Version %{version}, the layer says $layer" >&2; exit 1; }
DOCS_TREE_PIN=deploy/help-tree.txt DOCS_TREE_REPO=Open-Mixer/openmixer-www scripts/fetch-docs-tree.sh help-tree
grep -q '"mount": *"help"' help-tree/docs-tree.json || { echo "openmixer-manual: the pinned tree is not a /help/ tree" >&2; exit 1; }
[ -s help-tree/public/docs/manual/index.html ] || { echo "openmixer-manual: the pinned tree has no manual" >&2; exit 1; }

%install
mkdir -p %{buildroot}%{_datadir}/openmixer
cp -a help-tree/public %{buildroot}%{_datadir}/openmixer/manual

%files
%license LICENSE
# Named directories, never %%{_datadir}/openmixer/* -- the console's own packages own the rest of it.
%dir %{_datadir}/openmixer
%{_datadir}/openmixer/manual

%changelog
* Sun Nov 29 2026 Pau Aliagas <linuxnow@gmail.com> - 0.1.0-1
- The console's /help/ as its own package, built once outside the console's RPM.
