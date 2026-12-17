---
status: accepted
---

# Copy link uses a compressor of our own

A Bundle that starts from Presets holds all of their Items and Recipes (ADR-0013), which makes its URL about 46,800 characters in URL format version 1's way of writing (vanilla Minecraft 1.21.1 and Create 6.0.11). The owner wants links as short as they can be, and accepts that opening one takes a moment. So Copy link writes a format made for this data. It predicts each Item ID and Recipe from the ones before it, also by analogy (after `acacia_planks` → `acacia_stairs`, `birch_planks` → `birch_stairs`), and stores only what the prediction gets wrong. In a test it wrote the same Bundle in about 12,900 characters, and took about 0.6 seconds to write and 0.6 to read.

That is too slow for every edit, so the address bar keeps a fast format, with the data rearranged and then compressed with raw DEFLATE as in version 1 (ADR-0005). That fast format is URL format version 2. Copy link's links are share links with their own address, `https://mending-book.github.io/flowsheet/share/`, and their own format versions, starting at 1 (`…/share/#1.…`). A share link opens a page of its own, `share/index.html`, which reads it and goes on to the app's page with the Bundle in version 2, in place of itself in the browser history. Both formats hold the whole Bundle and open forever (ADR-0004), and so does the `share/` path.

## Considered Options

- **Only rearrange the data and use the browser's DEFLATE.** About 24,400 characters. Much less code to keep, but twice as long.
- **Brotli, zstd, or xz.** 27,500 characters at best on version 1's JSON without the names, and browsers can't all read them.
- **Leave out what no Flowsheet uses.** About 1,200 characters for 19 Processes. Rejected by the owner: a link holds the whole Bundle.
- **A format version for each, 2 and 3.** Rejected by the owner: a new version number reads as a new version of the data, but both hold the same Bundle.
- **Two modes of version 2, `#2.d…` and `#2.m…`.** Rejected by the owner, for a share link at its own address. The two formats share nothing but the version number, and a share link's address says what it is.

## Consequences

- The reader can never change once a link is out, not even in how it rounds. It may use only arithmetic that every browser does alike: whole numbers, or `+ - * /` on doubles, but not `Math.exp` or `Math.log`.
- The order of the Items and Recipes matters, and a link keeps it. The sizes above are for Items sorted by ID and Recipes by Machine. In the order the game's files come in, the same Bundle takes about 14,800 characters, so a Preset should be sorted.
- A link with both Presets still doesn't fit in a Discord message (2,000 characters). No compression gets there.
- An ID the display name can be made from needs no name in the link. Other names add to the length.
