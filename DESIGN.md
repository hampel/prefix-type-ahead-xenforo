# Design: Prefix Type-Ahead

How this add-on puts a type-ahead filter on XenForo's prefix chooser, and the contract of its
extension point. Written for the session building it, for Simon's review before it is built, and
for anyone writing an add-on that supplies extra search terms; *The extension point* is the
section an integrating add-on needs.

**Status, 2026-12-08: proposed, and only the parts no open choice touches are built** — the
add-on, `WordMatch` and its tests, the threshold option and the secrets declaration. The
type-ahead, the event and the extra-name results option wait for Simon's review. The choices still open are listed at the end.

## The problem

**XenForo 2.3's prefix chooser is a menu of every usable prefix with no way to filter it.** That
is fine at a dozen prefixes. A forum that offers hundreds — one prefix per organisation, grouped,
is the case that prompted this, at 919 in one forum — makes starting a thread a long scroll.

**This is a usability add-on, not a performance one.** A page carrying all 919 prefixes was measured
at 61 ms as a guest and 110 ms as a member, so rendering every prefix is affordable and the add-on
keeps doing it. What it adds is a way to find one.

## What XenForo has, read in 2.3.14

### One template serves every chooser that has a title box beside it

**`<xf:prefixinput>` renders the `prefix_input` template**, through `Templater::formPrefixInput()`,
for every caller in XenForo and XFRM:

| template | add-on | chooser |
|---|---|---|
| `forum_post_thread` | XF | post a thread |
| `thread_list_macros` | XF | quick thread, above the thread list |
| `thread_edit`, `post_edit` | XF | edit a thread's title, or its first post |
| `thread_move` | XF | move a thread, prefixes reloaded when the forum changes |
| `inline_mod_post_move`, `inline_mod_post_copy` | XF | moderator: posts to a new thread |
| `xfrm_resource_edit_macros` | XFRM | add or edit a resource |
| `xfrm_resource_move` | XFRM | move a resource |

**So one template modification covers threads and resources together.** The prefix type is a
variable of the template (`$prefixType`), and nothing else differs.

**XFMG has no prefixes.** There is no prefix entity, template or chooser in XFMG 2.3, so
"threads, resources and media" is threads and resources.

### The menu is built in the browser from a hidden select

**`prefix_input` prints a plain `<select>` of the prefixes, grouped in `<optgroup>`s**, hidden
when JavaScript runs (`u-noJsOnly`), and the same select again inside `<noscript>`.
`js/xf/prefix_menu.js` (`XF.PrefixMenu`) reads the select and renders the menu from a Mustache
template into `.js-prefixMenuContent`: a `menu-header` per group, a `menu-row` per prefix with
`data-prefix-id`, a `menu-separator` after each group, and *(no prefix)* last. Choosing a row sets
the select's value.

**It re-renders whenever the prefixes are reloaded.** Thread move, and any chooser given `href` and
`listen-to`, posts for a new set when the container changes and rebuilds the menu from the new
select. So the number of prefixes on offer is not known when the page is built, and a filter has
to survive the menu's contents being replaced.

### The thread list's filter and the moderator tools are a plain select

**`prefix_macros::select` is a native `<select>`, with no menu and no JavaScript**:

| template | add-on | chooser |
|---|---|---|
| `forum_filters`, `forum_prefixes` | XF | filter the thread list by prefix |
| `xfrm_filters`, `xfrm_category_prefixes` | XFRM | filter resources by prefix |
| `inline_mod_thread_apply_prefix`, `inline_mod_resource_apply_prefix` | XF, XFRM | moderator: apply a prefix |
| `inline_mod_thread_move`, `inline_mod_resource_move` | XF, XFRM | moderator: move |
| admin templates | XF, XFRM | batch update, feeds, category edit, search criteria |

A filter there is a different widget — a text box above a native select, pruning its options — with
its own behaviour on touch devices, where the native select opens the platform's picker.

### Prefix titles are phrases

**A prefix title is the phrase `<type>_prefix.<id>`, so it is in the visitor's language.** There is
no title column to store a folded copy beside, as Media Category Navigation does for category
titles; it would need one per language.

## Scope of the first release

**The `prefix_input` chooser, for threads and resources: every row of the first table above.** It
is where members start content, it is one template, and it already has every prefix in the page.

**Second release: the plain select**, as a handler of its own that any select can opt into with a
`data-xf-init` value — the thread list and resource filters, then the moderator tools. Doing it
second keeps the first release to one widget, and it gives an add-on with its own prefix select
above a thread list a way to adopt the same behaviour without depending on this one.

**Not planned: the admin control panel**, whose prefix selects are used by administrators,
rarely, and are not what this was asked for.

## Matching happens in the browser, extra names on request

**Titles are matched in the browser, against the select that is already in the page.** No request,
no delay, the visitor's own language, and it is right after a reload because it reads whatever the
menu was last built from.

**Names from other add-ons come from the server, only when someone types.** The alternative — every
other name written into the page — was rejected for three reasons:

- **the quick-thread box puts the chooser on every forum page a member views**, so the cost would be
  paid on every thread list, not only when a thread is started;
- every listener would run on every render, for names nobody searched;
- at 919 prefixes with a few names each, the page grows by tens of kilobytes for a feature used on a
  small fraction of views.

**So the type-ahead is two-stage.** Title matches show on every keystroke. Once the query has two
characters and typing pauses, 300 ms, one request asks the server for other names among the
prefixes this chooser offers, and those matches are added to the list as they arrive, each showing
the name that matched. A slow or failed request leaves the title matches as they are.

**No request is sent when nothing listens.** `XF\Extension::getListeners()` says whether the event
has a listener, and the template gives the chooser a search URL only when it has, so a forum with
no integrating add-on behaves as a pure client-side filter.

## The extension point: extra search terms from another add-on

**A code event, fired once per search request, lets another add-on match the query against its own
names for prefixes.** It is the prefix counterpart of Media Category Navigation's
`hampel_media_category_search_terms`, and deliberately the same shape.

The event is `hampel_prefix_search_terms`. **Its hint is the prefix content type**, `thread` or
`resource`, so a listener registers for the one it knows about. A listener has this signature:

```php
public static function prefixSearchTerms(
    string $contentType,
    string $query,
    array $words,
    array $prefixIds,
    int $limit,
    array &$matches
): void
```

- **`$contentType`** is `thread` or `resource`, the same as the hint.
- **`$query`** is what the visitor typed, trimmed, at least two characters.
- **`$words`** is the query split on whitespace, each word lower-cased, in the visitor's order.
  Match these, not `$query`.
- **`$prefixIds`** are the prefixes this chooser offers, as integers. Restrict to them. Without
  them a chooser offering one forum's 900 prefixes out of 3,000 would have its `$limit` used up by
  prefixes from other forums that the menu cannot show.
- **`$limit`** is the most matches the add-on will use. Add no more than that.
- **`$matches`** is keyed by prefix id, **starts empty**, and takes the name that matched. Add with
  `$matches[$prefixId] ??= 'the name that matched';`, so the first listener's name stands.

### What the add-on does with the answer

- **It checks `$prefixIds` before firing**: integers, of the content type, existing in its prefix
  cache, and usable by the visitor. An id that fails is dropped, so a listener never sees one, and
  the request cannot be used to read other names of prefixes the visitor may not use.
- **It drops any match outside `$prefixIds`**, and returns `{id, name}` pairs.
- **The browser drops any id not in its menu** and shows a prefix found by its title and by a
  listener once, as the title match.

### What a listener may rely on, and must not do

- **Do not check permissions.** The ids have been checked, and the answer is checked again.
- **Keep it cheap.** It runs while the visitor types, debounced, but still several times a search.
- **Return names, not markup.** The name is escaped when it is shown.
- **Answer for prefixes.** Mapping one's own records to prefixes is the listener's job.

### A listener matches with the add-on's own helper

**`Hampel\PrefixTypeAhead\Search\WordMatch` is part of the contract, with the same four methods as
Media Category Navigation's class of that name**: `condition()`, `order()`, `fold()` and
`foldSql()`, the same signatures and the same output. A listener written for one event ports to the
other by changing the namespace and the id column:

```php
use Hampel\PrefixTypeAhead\Search\WordMatch;

public static function prefixSearchTerms(
    string $contentType, string $query, array $words, array $prefixIds, int $limit, array &$matches
): void
{
    $db = \XF::db();
    $rows = $db->fetchAll('
        SELECT prefix_id, name
        FROM xf_vendor_names
        WHERE prefix_id IN (' . $db->quote($prefixIds) . ')
            AND ' . WordMatch::condition('name', $words) . '
        ORDER BY ' . WordMatch::order('name', $query) . '
        LIMIT ' . (int) $limit
    );

    foreach ($rows AS $row)
    {
        $matches[$row['prefix_id']] ??= $row['name'];
    }
}
```

**Keep the names on the same collation as `xf_thread.title`**, `utf8mb4_general_ci` on a standard
install, which is what this add-on's own `WordMatch` tests run against.

**Calling it needs no dependency**, for the same reason as in the sibling: the event fires only when
this add-on is installed. An add-on answering both events uses each add-on's class inside that
add-on's listener.

**The name, the hint, the signature, the matching rule and the four `WordMatch` methods are a
public contract.** Changing any of them is a breaking change, made only in a version bump that says
so in `CHANGELOG.md`.

## Matching rules are Media Category Navigation's, copied

**A member gets the same behaviour in both add-ons**: each word of the query must match the start
of some word in the name, in any order; a word starts after a space, `-`, `(`, `/`, `.`, `,`, `;`,
a straight or curly apostrophe or `"`; and the letters `utf8mb4_general_ci` treats as letters of
their own — `ø`, `æ`, `œ`, `ł`, `ŀ`, `đ`, `ð`, `þ`, `ß`, `ħ`, `ŧ`, `ŋ`, `ĳ`, `ƒ`, `ǥ`, `ɨ` — are
folded to what an ordinary keyboard types.

**`WordMatch` is copied, not shared, so neither add-on depends on the other.** Making one require
the other was ruled out in the brief without Simon's agreement, and a shared Composer package
would make both ship a private `vendor/` at runtime that neither has today. The cost of copying is
drift, so:

- **the two `FOLD` and `SEPARATORS` constants are identical**, and each add-on's test suite holds
  its class to the same fixture of names and expected folds, a copy of the sibling's;
- **each add-on's `DESIGN.md` names the other as its twin**, so a change to the rule in one is a
  question for the other. The sibling's needs that line added, which is a request for its session.

**The browser does the same matching without a second copy of the table.** The template writes
`WordMatch::FOLD` and `WordMatch::SEPARATORS` into the page once, as JSON, and the script reads
them, so the PHP class is the only place the letters are listed. Folding in the browser is
lower-casing, Unicode decomposition with the combining marks removed — which does what the
collation does for `é`, `ü`, `ç` — then the `FOLD` table, applied to the title and to the query
alike. The word-start test is the SQL condition's own: the folded name begins with the word, or
contains a separator followed by it.

**Results stay in the menu's own order and groups.** Rows that do not match are hidden, and so is a
group with no rows left, so a prefix keeps its group heading and two prefixes with the same title
in different groups can still be told apart. The sibling ranks begins-with first and shorter first;
a menu whose order an administrator set, in groups, is better left in that order. This is the one
place the two add-ons differ, and it is listed as open below.

## Below a threshold the stock menu is left alone

**The filter box appears only when the chooser offers at least a set number of prefixes**, counted
in the browser from the select each time the menu is built, so a chooser that reloads from 5
prefixes to 900 gains the box then. The option defaults to 25. At 0 it is always shown.

## Keyboard, touch, and without JavaScript

- **The box sits at the top of the menu, outside the part `XF.PrefixMenu` rebuilds**, added by the
  same template modification. It survives a reload; the filter is applied again to the new rows.
- **On opening the menu with a keyboard or mouse, the box has focus**, so a member types straight
  away. Down and Up move through the visible rows, Enter chooses the highlighted one, or the only
  one, and never submits the form. Escape clears the box if it has text, and otherwise closes the
  menu as before.
- **On a touch device the box is not focused on opening**, since that raises the on-screen keyboard
  over a menu the member may only want to scroll. A tap on the box does it. This is a choice, and
  listed below.
- **The rows keep XenForo's markup and click handling**, so choosing a row does exactly what it did,
  including usage help and focusing the title.
- **With JavaScript off, nothing changes**: the add-on touches only the menu, which is not shown, and
  the `<noscript>` select is stock. **With the add-on disabled, the template modification is gone**
  and the chooser is stock.
- **It attaches as a handler of its own on the same element**, `prefix-menu prefix-type-ahead`,
  rather than extending `XF.PrefixMenu`. It depends on the menu's markup, which the template
  modification depends on anyway, and not on `XF.PrefixMenu`'s method names; it watches
  `.js-prefixMenuContent` for the rebuild.

## Options

| option | default | does |
|---|---|---|
| threshold | 25 | below this many prefixes in a chooser the stock menu is left alone |
| extra-name results | 20 | the `$limit` passed to listeners |

## Open choices

- **Order of results**: the menu's own order and groups, as proposed, or the sibling's ranking.
- **Focus on touch devices**: not focused on opening, as proposed, or focused like everywhere else.
- **Whether the thread list's filter belongs in the first release** rather than the second.
- **Whether the sibling's `DESIGN.md` gets the twin line**, which is its session's to add.
