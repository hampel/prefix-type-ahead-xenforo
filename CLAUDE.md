# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this
repository.

Prefix Type-Ahead is a XenForo add-on (`Hampel/PrefixTypeAhead`) that adds a type-ahead filter to
XenForo's prefix chooser, for threads and XFRM resources. The repository root is the add-on
directory, `src/addons/Hampel/PrefixTypeAhead/` inside a XenForo install.

**Read `DESIGN.md` before changing anything.** It holds how XenForo's chooser is built, what the
add-on covers, and the extension point's contract, which another add-on codes against.

## The add-on is generic, and may be published

**Nothing committed names a real forum, site, host or path**, including commit messages. The forum
that prompted it and the measurements taken there are in `CLAUDE.local.md`, gitignored. Describe a
large forum by its numbers, never by its name.

## `WordMatch` has a twin, and the two must not drift

**`Search/WordMatch.php` is a copy of Media Category Navigation's class of the same name**, so a
member gets the same matching in both add-ons without either depending on the other. Its `FOLD`
and `SEPARATORS` tables are pinned by `tests/Unit/WordMatchTwinTest.php`, and
`tests/Feature/WordMatchTest.php` is that add-on's fixture, unchanged. **A failing twin test is not
fixed by editing the expected values**: a change to the matching rule is a change to raise for
both add-ons.

## The extension point is a public contract

**Changing the search-terms event's name, hint, signature or meaning breaks every add-on that
listens to it**, and none of them is in this repository to fail a test. Change it only in a version
bump that says so in `CHANGELOG.md`, and update `DESIGN.md` in the same commit. The same holds for
`WordMatch`'s four public methods.

## Two things that look like omissions and are not

**The add-on has no `<prefix>:config` or `<prefix>:validate` command, by decision.** All three
questions that would call for them answer no: its settings are two numbers, nothing it does runs
unattended, and its whole configuration fits on one options page. Add them if that changes, such
as a setting that reaches outside the forum.

**`composer.json` pins `config.platform.php` to 8.3 while the add-on runs on PHP 7.2**, the floor
XenForo 2.3 sets. Composer installs only development tools here, and they need 8.3; nothing
Composer resolves ships in the release. The 7.2 floor is checked by `phpstan.floor.neon` instead.
If a runtime package is ever added, the pin has to drop to the floor.

## Commands

Run from the XenForo install root; `cmd.php` resolves the install from its own location, so a path
to it works from this directory too.

```bash
php cmd.php xf-dev:import --addon=Hampel/PrefixTypeAhead       # after hand-editing _output/
php cmd.php xf-dev:lint-templates --addon=Hampel/PrefixTypeAhead
php cmd.php xf-addon:export Hampel/PrefixTypeAhead             # DB -> _output/, this add-on only
```

**Never run `xf-dev:export`** — its `--addon` defaults to every add-on on the install, and it
overwrites `_output/` from the database.

## Tests

`composer.json` is dev-only; `vendor/` never ships, and `build.json` strips the test and analysis
files from the release.

```bash
composer install
vendor/bin/phpunit
vendor/bin/phpstan analyse                        # level max
vendor/bin/phpstan analyse -c phpstan.floor.neon  # syntax at the PHP 7.2 floor
```

**The chooser itself is tested in a browser**, by `tests/Browser/run.sh`, which needs node 22,
`google-chrome`, the add-on installed on a forum, and the script present in that forum's `js/`. Its
header has the invocation. Run it after any change to `_files/js/` or to the template
modifications; PHPUnit cannot see either.

**The script is served from the forum's `js/`, not from `_files/`.** Without
`$config['development']['fullJs']`, XenForo loads `js/hampel/prefix_type_ahead/type_ahead.js` from
the install root, which a release puts there through `build.json`'s `additional_files`. A
development install needs it there too, as a link to `_files/js/hampel/prefix_type_ahead`.

**A test of search matching runs on a table column, never on string literals.** A literal takes
the connection's collation, which can fold more than the column's, so a derived table of literals
passes or fails for the wrong reason. `tests/Feature/WordMatchTest.php` builds a temporary table
with the collation of `xf_thread.title`.
