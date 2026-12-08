# Testing Prefix Type-Ahead

What the add-on touches, what can break without an error, what the suites settle, and what still
needs a person. `DESIGN.md` explains why each piece is built the way it is.

## Surfaces

| what | where | for |
|---|---|---|
| template modification `hampel_pta_prefix_menu_init` | `public:prefix_input` | adds the handler and its settings beside `prefix-menu` |
| template modification `hampel_pta_prefix_menu_box` | `public:prefix_input` | the filter box, the script and the stylesheet at the top of the menu |
| template `hampel_prefix_type_ahead.less` | public | the box, the "no match" line, the highlight, the other name |
| script `js/hampel/prefix_type_ahead/type_ahead.js` | the forum's `js/`, from `_files/` | the filter, the keyboard, the request for other names |
| listener `templater_template_pre_render` | hint `public:prefix_input` | `Listener::prefixInputPreRender()` gives the template its settings |
| listener `hampel_admin_api_redaction` | — | declares no secrets to the Admin API; idle without it |
| route `prefix-type-ahead/search` | public, POST only | other names, from listeners to the event below |
| code event `hampel_prefix_search_terms` | fired by `Search\OtherNames` | the extension point other add-ons answer; a public contract |
| options `hampelPrefixTypeAheadThreshold`, `hampelPrefixTypeAheadResults` | group `hampelPrefixTypeAhead` | when the box appears; how many other names are used |

**`public:prefix_input` draws every chooser with a title box beside it**, for threads and
resources: posting, editing, the quick thread box and moving a thread.

## Fragile points

- **The script reads XenForo's menu markup, not its code.** It expects `a[data-prefix-id]` rows
  inside `.js-prefixMenuContent`, grouped by `h3.menu-header` and closed by `hr.menu-separator`,
  and listens for `menu:opened` and `menu:closed`. A change to any of those stops the filter with no
  error; the browser test is what notices.
- **Escape is handled against XenForo's own behaviour**, which closes every menu on Escape's keyup
  at the document body. If that moves, Escape with text in the box may close the menu as well.
- **The script is served from `js/`, not from `_files/`.** A release puts it there through
  `build.json`'s `additional_files`; a release without it ships no script, and the box never
  appears, with nothing in the error log.
- **Uninstalling the add-on deletes every other add-on's listener to its event**, and reinstalling
  does not restore them. `xf:addon-rebuild` on the listening add-on does.
- **Both template modifications match a short string**, `data-xf-init="prefix-menu"` and
  `<div class="menu-content">`, once each in every XenForo release from 2.1.0 to 2.3.14. A core
  change to `prefix_input` is the likeliest way for either to stop applying, and the admin
  panel's template modification list then shows it as not applied.

## Automated

Run from the add-on directory:

```bash
composer install
vendor/bin/phpunit
vendor/bin/phpstan analyse                        # level max
vendor/bin/phpstan analyse -c phpstan.floor.neon  # syntax at the PHP 7.2 floor
FORUM_URL=http://forum.test XF_ROOT=/path/to/xenforo tests/Browser/run.sh
```

- **PHPUnit** covers `WordMatch` against Media Category Navigation's fixture and pinned tables, on a
  column with `xf_thread.title`'s collation. It also covers the search class against real prefixes
  in a rolled-back transaction: the event's arguments, offered and usable prefixes only, the limit
  and the hint. Then the route, which refuses a GET and a missing CSRF token, the settings the
  chooser is given, and the secrets declaration. It passes in random order and file by file.
- **The browser test** renders the real chooser through the add-on's template modifications,
  for threads and for resources, fills it with 46 prefixes in two groups and drives it in headless
  Chrome against a stub for the endpoint. It covers:
  - folding (`kobenhavn`, `lodz`, `strasse`, `aebeltoft`), word starts, and not matching inside a
    word;
  - a title in two groups, an ungrouped prefix, and the threshold;
  - names from the server, a dropped unknown id, the 300 ms debounce, and the content type, the
    ids and the CSRF token in the request;
  - Escape, the arrow keys, and Enter choosing without submitting the form;
  - opening by touch;
  - no console error and no failed request, other than XenForo's own background POSTs.

  **It writes nothing to the forum.** The stub serves the page and passes the forum's reads
  through, so everything is one origin, and it refuses every other request. The login keep-alive
  and the job trigger are refused with the rest; any other refused request fails the run.

  It needs node 22, `google-chrome`, ports 8765 and 9333 free, and the add-on installed on the
  forum named, with the script in its `js/`. For a forum in a container, `XF_ROOT` is the path
  inside it and `XF_PHP` runs PHP there; the header of `run.sh` has the form.

### Release zip on XenForo 2.3.0

**The release zip installs, runs and uninstalls on XenForo 2.3.0 Patch 2 with XFRM 2.3.0**,
the floor `addon.json` declares, with development off as on a customer forum. Run on 2026-12-08
in a disposable Docker forum on PHP 8.3:

- the install took the release path (*Importing add-on data*), wrote no `_output/`, put the
  script in `js/`, and applied both template modifications once;
- PHPUnit passed with the same count and no skips, the browser test passed against that forum,
  and the forum, resource and admin pages rendered with an empty error log;
- the uninstall removed every row the add-on owns and left the forum serving.

The error log is weaker evidence there than it looks: 2.3.0 drops error-log writes made from the
command line.

## Needs a human

- **How the box looks in a third-party style**, and in a right-to-left language. The browser test
  checks behaviour, not appearance.
- **A real phone or tablet.** Headless Chrome emulates the touch that opens the menu, but not the
  on-screen keyboard the add-on avoids raising.
- **Posting a real thread** with a prefix chosen by typing, through the quick thread box and the
  full form.
- **A listener answering on a real forum**: the browser test answers with a stub, and PHPUnit calls
  the search class directly.
- **That a release carries the script**: unzip it and confirm
  `upload/js/hampel/prefix_type_ahead/type_ahead.js` is there, since the build cannot fail when it
  is not.
