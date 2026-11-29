#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
#
# The publish half of a new docs tree: attach a built tarball to a release of this repository and open the
# pull request that moves deploy/docs-tree.<channel>.txt to it. The tree is built elsewhere
# (scripts/build-docs-tree.mjs --emit, where the openmixer checkout is; the docs-trees playbook of the operations
# repository runs it on the desk); this script needs only this repository and `gh`, so the same call
# serves the desk and the job on the openmixer side. The pin stays a reviewed pull request.
#
#   scripts/pin-docs-tree.sh <docs-tree.tar.gz> <openmixer-revision>
#
# DOCS_CHANNEL=production|staging|devel (default production) picks the pin (scripts/docs-channels.mjs) and the
# release: docs-<revision> for production, docs-<channel>-<revision> for the others, since one revision built for
# two mounts is two trees.
# DRY_RUN=1 rewrites the pin in the working tree and stops: no release, no branch, no push.
# NO_PR=1 attaches the release and rewrites the pin, then stops: the caller commits the pin in its own branch.
#
# Never a force push: a branch docs-tree-<channel>-<revision> that already exists on origin is left as it is
# (the pull request it carries already moves the pin to that revision) and the release asset is replaced.
set -euo pipefail
tarball="${1:?usage: scripts/pin-docs-tree.sh <docs-tree.tar.gz> <openmixer-revision>}"
rev="${2:?usage: scripts/pin-docs-tree.sh <docs-tree.tar.gz> <openmixer-revision>}"
here="$(cd "$(dirname "$0")/.." && pwd)"
channel="${DOCS_CHANNEL:-production}"
case "$channel" in production|staging|devel) ;; *) echo "pin-docs-tree: no channel $channel (production, staging, devel)" >&2; exit 2 ;; esac
# DOCS_MOUNT=help pins the console's /help/ tree, the openmixer-manual package's (deploy/help-tree.txt), on its own
# help-<revision> release and help-tree-<revision> branch, so it never meets the site's tree of the same revision.
mount="${DOCS_MOUNT:-site}"
case "$mount" in site|help) ;; *) echo "pin-docs-tree: no mount $mount (site, help)" >&2; exit 2 ;; esac
if [ "$mount" = help ]; then pin="${DOCS_TREE_PIN:-$here/deploy/help-tree.txt}"; else pin="${DOCS_TREE_PIN:-$here/deploy/docs-tree.$channel.txt}"; fi
repo="${DOCS_TREE_REPO:-Open-Mixer/openmixer-www}"

[ -f "$tarball" ] || { echo "pin-docs-tree: no file $tarball" >&2; exit 2; }
case "$rev" in *[!0-9a-f]*|'') echo "pin-docs-tree: the openmixer revision is a commit hash, got '$rev'" >&2; exit 2 ;; esac
if [ "$mount" = help ]; then tag="help-$rev"; elif [ "$channel" = production ]; then tag="docs-$rev"; else tag="docs-$channel-$rev"; fi
asset="$(basename "$tarball")"; sha="$(sha256sum "$tarball" | cut -d' ' -f1)"
if [ "$mount" = help ]; then what="Help tree"; else what="Docs tree ($channel)"; fi

# the comment block and the branch line stay; only the four pin lines change, and a pin that has none yet (a channel's
# first tree) gets them after its comments
[ -f "$pin" ] || { echo "pin-docs-tree: no pin $pin (it names the branch the tree follows)" >&2; exit 2; }
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
if grep -q '^release ' "$pin"; then
  awk -v tag="$tag" -v asset="$asset" -v sha="$sha" -v rev="$rev" '
    $1 == "release" { print "release " tag; next }
    $1 == "asset"   { print "asset " asset; next }
    $1 == "sha256"  { print "sha256 " sha; next }
    $1 == "openmixer" { print "openmixer " rev; next }
    { print }' "$pin" > "$tmp"
else
  awk -v tag="$tag" -v asset="$asset" -v sha="$sha" -v rev="$rev" '
    !done && !/^#/ { print "release " tag; print "asset " asset; print "sha256 " sha; print "openmixer " rev; done = 1 }
    { print }
    END { if (!done) { print "release " tag; print "asset " asset; print "sha256 " sha; print "openmixer " rev } }' "$pin" > "$tmp"
fi
cat "$tmp" > "$pin"
if [ -n "${DRY_RUN:-}" ]; then echo "pin-docs-tree: $pin now pins $tag ($sha)"; exit 0; fi
[ -n "$(git -C "$here" status --porcelain -- "$pin")" ] || { echo "pin-docs-tree: $pin already pins $tag ($sha)"; exit 0; }

cd "$here"
# A second tree from the same revision (a fix to the build, not to openmixer) replaces the asset of
# the release that revision already has; the pull request of that revision, if one is open, is left as it is.
if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then
  gh release upload "$tag" "$tarball" -R "$repo" --clobber
else
  gh release create "$tag" "$tarball" -R "$repo" --prerelease --title "$what from openmixer $rev" \
    --notes "The $channel documentation tree built from Open-Mixer/openmixer at $rev."
fi
if [ -n "${NO_PR:-}" ]; then echo "pin-docs-tree: release $tag carries $asset; $pin pins it, uncommitted"; exit 0; fi
if [ "$mount" = help ]; then branch="help-tree-$rev"; elif [ "$channel" = production ]; then branch="docs-tree-$rev"; else branch="docs-tree-$channel-$rev"; fi
if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
  echo "pin-docs-tree: origin already has $branch; its pull request moves the pin, the release asset is replaced"
  git checkout -- "$pin"
  exit 0
fi
git switch -c "$branch"
git add "$pin"
git commit -S -m "$what from openmixer $rev"
git push -u origin "$branch"
body="Moves ${pin#"$here/"} to release $tag (sha256 $sha). The run of this pull request is the dry run of the whole site."
if gh pr view "$branch" -R "$repo" >/dev/null 2>&1; then
  gh pr edit "$branch" -R "$repo" --body "$body"
else
  gh pr create -R "$repo" --title "$what from openmixer $rev" --body "$body"
fi
