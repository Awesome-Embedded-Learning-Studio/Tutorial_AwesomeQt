#!/usr/bin/env bash
# no-void-cast: reject '(void)x' casts — parameters get [[maybe_unused]],
# discarded calls become bare calls. Exit 1 names every offender.
# 用法: no-void-cast.sh <file>...  (可直接挂 git pre-commit 或 CI)
status=0
for file in "$@"; do
    if grep -nP '\(void\)\s*[A-Za-z_]' "$file" >/dev/null; then
        echo "no-void-cast: $file — use [[maybe_unused]] or a bare call instead of '(void)x':"
        grep -nP '\(void\)\s*[A-Za-z_]' "$file"
        status=1
    fi
done
exit "$status"
