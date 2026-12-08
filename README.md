# Type-ahead prefix chooser for XenForo

A XenForo add-on for forums whose prefix choosers offer more prefixes than anyone wants to scroll
through. Where a member picks a prefix for a thread or a resource, it adds a box to the prefix menu
that filters it by typing part of a prefix's name.

## Using it

**Open the prefix menu and type.** Every word typed must start a word of the prefix's name, in any
order, and letters such as `ø`, `ł` and `ß` are found by their plain spellings, with accents
ignored. The menu keeps its own order and its group headings.

- the arrow keys move through what is left, and Enter chooses the highlighted prefix, or the
  only one left, without submitting the form;
- Escape clears the box, and a second Escape closes the menu;
- opened by touch, the menu does not raise the keyboard until the box is tapped.

## Requirements

- XenForo 2.3.0 or later

XenForo Resource Manager is not required; its choosers are covered when it is installed.

## Options

- **Prefix count for the type-ahead**, default 25: a chooser offering fewer prefixes than this is
  left as XenForo draws it.
- **Results from other names**, default 20: the most prefixes another add-on may add to one search.

## Extra search terms

Another add-on can supply additional names for a prefix — a former name, an alternative spelling —
by listening to a code event, so a member typing one of those finds the prefix too. `DESIGN.md`,
in the source repository, describes the contract.

**Uninstalling this add-on removes the other add-on's listener as well.** XenForo deletes every
listener to an event when the event is deleted, whichever add-on owns the listener, and
reinstalling this add-on does not bring it back. After a reinstall, rebuild the add-on that
listens:

```bash
php cmd.php xf:addon-rebuild Vendor/ListeningAddOn
```

An upgrade does not delete the event, so it does not affect listeners.

## Licence

MIT. See `LICENSE.md`.
