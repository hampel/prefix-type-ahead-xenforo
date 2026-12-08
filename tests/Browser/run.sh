#!/usr/bin/env bash
# Drives the prefix chooser in headless Chrome: folding, word starts, groups, the threshold,
# keyboard, touch, the resource chooser, and names from the server, against a stub that stands
# in for the endpoint. It fails on any console error or failed request the harness cannot explain.
#
#   FORUM_URL=http://forum.test XF_ROOT=/path/to/xenforo tests/Browser/run.sh
#
# Needs node 22 or later and google-chrome, the add-on installed on that forum, and its
# js/hampel/prefix_type_ahead/ directory present under XF_ROOT, as a release puts it there.
# Ports 8765 (the stub) and 9333 (Chrome's debugger) must be free. Nothing is written to the forum.
set -euo pipefail

: "${FORUM_URL:?set FORUM_URL to the base URL of the forum, with no trailing slash}"
: "${XF_ROOT:?set XF_ROOT to the XenForo install root}"

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
# google-chrome is a wrapper script, so its own pid is not the browser's: match on the profile
trap 'kill "${STUB:-}" 2>/dev/null; pkill -f -- "--user-data-dir=$WORK/chrome" 2>/dev/null; sleep 1; rm -rf "$WORK"' EXIT

# the chooser exactly as the template renders it, with the add-on's modifications, once for each
# prefix type. The type only labels the chooser, and build.mjs replaces the options, so the thread
# prefixes stand in for the resource ones, which a forum may have none of.
for TYPE in thread resource; do
	php -r '
require getenv("XF_ROOT") . "/src/XF.php"; XF::start(getenv("XF_ROOT"));
$app = XF::setupApp("XF\Pub\App"); $app->start(true);
$prefixes = XF::repository("XF:ThreadPrefix")->getVisiblePrefixListData()["prefixesGrouped"];
echo $app->templater()->formPrefixInput($prefixes, ["type" => $argv[1], "prefix-value" => 0, "textbox-value" => ""]);
' "$TYPE" > "$WORK/chooser-$TYPE.html"
done

# a real page as a guest, for XenForo's scripts, styles and config
curl -sfL "$FORUM_URL/index.php" -o "$WORK/page.html"

node "$HERE/build.mjs" "$WORK" > /dev/null
node "$HERE/stub.mjs" "$WORK" & STUB=$!

HOST="$(node -e 'console.log(new URL(process.argv[1]).hostname)' "$FORUM_URL")"
# Chrome resolves .local names over mDNS rather than the hosts file, so map the name explicitly
google-chrome --headless=new --remote-debugging-port=9333 --user-data-dir="$WORK/chrome" \
	--host-resolver-rules="MAP $HOST 127.0.0.1" --no-first-run --no-default-browser-check \
	about:blank > /dev/null 2>&1 &
sleep 3

node "$HERE/drive.mjs" "$WORK"
