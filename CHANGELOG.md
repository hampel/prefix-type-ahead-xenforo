# CHANGELOG

## 1.0.0 (unreleased)

- first release
- a filter box at the top of the prefix menu, wherever a thread or resource prefix is chosen, once
  the chooser offers at least the number of prefixes set in the options (25 by default)
- every word typed must start a word of the prefix's name, in any order; letters such as `ø`,
  `æ`, `ł` and `ß` are found by their plain spellings, and accents are ignored
- results keep the menu's order and group headings; the arrow keys move through them, Enter
  chooses without submitting the form, and Escape clears the box before it closes the menu
- the `hampel_prefix_search_terms` code event, for another add-on to supply other names for a
  prefix, such as a former name; such names are shown beside the prefix they matched, and only for
  prefixes the member may use
