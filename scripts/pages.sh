#!/usr/bin/env bash
# Turn the GitHub Pages demo of the main branch on or off.
set -euo pipefail

repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)

case "${1:-}" in
  on)
    gh variable set PAGES_ENABLED --body true
    gh api -X POST "repos/$repo/pages" -f build_type=workflow >/dev/null 2>&1 \
      || gh api -X PUT "repos/$repo/pages" -f build_type=workflow >/dev/null
    gh workflow run pages.yml --ref main
    echo "Pages on; deploying main to $(gh api "repos/$repo/pages" -q .html_url)"
    ;;
  off)
    gh variable set PAGES_ENABLED --body false
    gh api -X DELETE "repos/$repo/pages" >/dev/null 2>&1 || true
    echo "Pages off; the site is taken down and pushes to main no longer deploy"
    ;;
  status)
    echo "PAGES_ENABLED=$(gh variable get PAGES_ENABLED 2>/dev/null || echo unset)"
    gh api "repos/$repo/pages" -q .html_url 2>/dev/null || echo "Pages is not enabled"
    ;;
  *)
    echo "usage: scripts/pages.sh on|off|status" >&2
    exit 1
    ;;
esac
