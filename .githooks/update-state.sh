#!/usr/bin/env bash
# Auto-generated repository state file for AI agent context persistence.
# This script regenerates REPO_STATE.md on every commit, checkout, merge,
# and rewrite so that any CLI entering the repository knows the current state
# without starting from scratch.

set -e

REPO_ROOT=$(git rev-parse --show-toplevel)
cd "$REPO_ROOT"

BRANCH=$(git branch --show-current 2>/dev/null || echo "detached")
COMMIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "N/A")
COMMIT_MSG=$(git log -1 --format="%s" 2>/dev/null || echo "N/A")
COMMIT_DATE=$(git log -1 --format="%ci" 2>/dev/null || echo "N/A")
COMMIT_COUNT=$(git rev-list --count HEAD 2>/dev/null || echo "0")
REMOTE_URL=$(git remote get-url origin 2>/dev/null || echo "N/A")

# Working tree status
STATUS=$(git status --short 2>/dev/null || echo "")
if [ -z "$STATUS" ]; then
    TREE_STATUS="clean"
else
    TREE_STATUS="dirty"
fi

# Recent commit history (last 10)
RECENT_COMMITS=$(git log --oneline -10 2>/dev/null || echo "N/A")

# Total files tracked
TRACKED_FILES=$(git ls-files 2>/dev/null | wc -l)

# Total contributors
CONTRIBUTORS=$(git shortlog -sn --no-merges 2>/dev/null | wc -l)

LAST_UPDATED=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

python3 - "$BRANCH" "$COMMIT_HASH" "$COMMIT_MSG" "$COMMIT_DATE" "$COMMIT_COUNT" "$TREE_STATUS" "$TRACKED_FILES" "$CONTRIBUTORS" "$REMOTE_URL" "$RECENT_COMMITS" "${STATUS:-(clean — no uncommitted changes)}" "$LAST_UPDATED" << 'PYEOF'
import sys

branch, commit_hash, commit_msg, commit_date, commit_count, tree_status, tracked_files, contributors, remote_url, recent_commits, status, last_updated = sys.argv[1:13]

with open("REPO_STATE.md", "r") as f:
    content = f.read()

content = content.replace("BRANCH_PLACEHOLDER", branch)
content = content.replace("COMMIT_HASH_PLACEHOLDER", commit_hash)
content = content.replace("COMMIT_MSG_PLACEHOLDER", commit_msg)
content = content.replace("COMMIT_DATE_PLACEHOLDER", commit_date)
content = content.replace("COMMIT_COUNT_PLACEHOLDER", commit_count)
content = content.replace("TREE_STATUS_PLACEHOLDER", tree_status)
content = content.replace("TRACKED_FILES_PLACEHOLDER", tracked_files)
content = content.replace("CONTRIBUTORS_PLACEHOLDER", contributors)
content = content.replace("REMOTE_URL_PLACEHOLDER", remote_url)
content = content.replace("RECENT_COMMITS_PLACEHOLDER", recent_commits)
content = content.replace("STATUS_PLACEHOLDER", status)
content = content.replace("LAST_UPDATED_PLACEHOLDER", last_updated)

with open("REPO_STATE.md", "w") as f:
    f.write(content)
PYEOF
