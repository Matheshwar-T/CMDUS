# Known limitations

- Option-level explanations exist only for the 47 curated commands. Other programs show their tldr description, and their flags are marked *unknown*.
- Bash `case … esac` patterns, here-documents and arrays are tokenized but not explained in detail.
- Zsh and fish-specific syntax is parsed with the POSIX rules. Cisco IOS has library pages but no dedicated parser.
- SQL analysis is clause-level only, with no dialect-specific grammar.
- Only 1,483 of the 7,729 imported pages have a category. The rest appear under their platform.
- Environment detection is heuristic. Short, ambiguous inputs (such as `cd ..`) may need the environment picked by hand.
- No Playwright end-to-end suite yet. The UI was checked by hand in desktop and mobile viewports.
- The workspace uses `localStorage` (about 5 MB limit), not IndexedDB.
