#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
publisher="$repo_root/scripts/publish-release-mirror.sh"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

git init --bare --quiet "$tmp_dir/mirror.git"
git init --quiet "$tmp_dir/source"
git -C "$tmp_dir/source" config user.name test
git -C "$tmp_dir/source" config user.email test@example.invalid

commit_content() {
  local content="$1"
  printf '%s\n' "$content" > "$tmp_dir/source/release.txt"
  git -C "$tmp_dir/source" add release.txt
  git -C "$tmp_dir/source" commit --quiet -m "$content"
  git -C "$tmp_dir/source" rev-parse HEAD
}

remote_ref() {
  git --git-dir="$tmp_dir/mirror.git" rev-parse "$1"
}

old_sha="$(commit_content old)"
(cd "$tmp_dir/source" && "$publisher" "$tmp_dir/mirror.git" "$old_sha" v1.0.0 test-package)
old_main="$(remote_ref refs/heads/main)"
test "$(remote_ref refs/tags/v1.0.0)" = "$old_main"

(cd "$tmp_dir/source" && "$publisher" "$tmp_dir/mirror.git" "$old_sha" v1.0.0 test-package)
test "$(remote_ref refs/heads/main)" = "$old_main"

new_sha="$(commit_content new)"
(cd "$tmp_dir/source" && "$publisher" "$tmp_dir/mirror.git" "$new_sha" v1.1.0 test-package)
new_main="$(remote_ref refs/heads/main)"
test "$new_main" != "$old_main"
git --git-dir="$tmp_dir/mirror.git" merge-base --is-ancestor "$old_main" "$new_main"
test "$(remote_ref refs/tags/v1.1.0)" = "$new_main"

(cd "$tmp_dir/source" && "$publisher" "$tmp_dir/mirror.git" "$old_sha" v1.0.0 test-package)
test "$(remote_ref refs/heads/main)" = "$new_main"
test "$(remote_ref refs/tags/v1.0.0)" = "$old_main"

if (cd "$tmp_dir/source" && "$publisher" "$tmp_dir/mirror.git" "$new_sha" v1.0.0 test-package); then
  echo "publisher accepted an existing tag with a different tree" >&2
  exit 1
fi
test "$(remote_ref refs/heads/main)" = "$new_main"

# Credentials must reach git and the Infisical CLI through the environment, never their arguments.
argv_log="$tmp_dir/argv.log"
mkdir -p "$tmp_dir/bin" "$tmp_dir/home/.local/bin"
cat > "$tmp_dir/bin/git" <<'SH'
#!/usr/bin/env bash
printf 'git %s\n' "$*" >> "$ARGV_LOG"
PATH="${PATH#*:}"
if [ "$1" = push ]; then
  git config --get-all http.https://github.com/.extraheader > "$ARGV_LOG.header"
fi
exec git "$@"
SH
cat > "$tmp_dir/home/.local/bin/mise" <<'SH'
#!/usr/bin/env bash
printf 'mise %s\n' "$*" >> "$ARGV_LOG"
case "$*" in
  *" infisical login "*)
    [ "$INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET" = client-secret-value ] || exit 3
    echo access-token-value
    ;;
  *" infisical secrets get MIRROR_PUSH_TOKEN "*)
    [ "$INFISICAL_TOKEN" = access-token-value ] || exit 4
    echo push-token-value
    ;;
esac
SH
chmod +x "$tmp_dir/bin/git" "$tmp_dir/home/.local/bin/mise"

read_secret() {
  HOME="$tmp_dir/home" ARGV_LOG="$argv_log" INFISICAL_TOKEN="" INFISICAL_CLIENT_ID=client-id-value \
    INFISICAL_CLIENT_SECRET=client-secret-value "$repo_root/scripts/read-release-secret.sh" "$1"
}
test "$(read_secret MIRROR_PUSH_TOKEN)" = push-token-value
if read_secret MISSING 2>/dev/null; then
  echo "an empty release secret was accepted" >&2
  exit 1
fi

newest_sha="$(commit_content newest)"
(cd "$tmp_dir/source" && PATH="$tmp_dir/bin:$PATH" ARGV_LOG="$argv_log" \
  GIT_AUTH_HEADER="AUTHORIZATION: basic header-value" \
  "$publisher" "$tmp_dir/mirror.git" "$newest_sha" v1.2.0 test-package)
if grep -E 'client-secret-value|access-token-value|push-token-value|header-value' "$argv_log"; then
  echo "a release credential reached a process argument" >&2
  exit 1
fi
grep -q '^mise .* infisical login ' "$argv_log"
test "$(cat "$argv_log.header")" = "AUTHORIZATION: basic header-value"

echo "release mirror publication tests passed"
