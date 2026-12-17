---
status: accepted
---

# A Preset is a file outside the app, copied whole into a new Bundle

A Preset is a JSON file of Items, Tags, and Recipes at some `https` URL. When the player starts a new Bundle, they can give the URLs of one or more Presets. The app fetches each and copies everything in them into the Bundle. After that the Bundle has no tie to its Presets. Its URL holds all of it, so it opens without them, and a Preset can change, move, or go away without breaking any Bundle (ADR-0004). The app ships no Presets and lists none. Any Bundle can be saved as a Preset file, without its Flowsheets, to put wherever its author likes.

ADR-0004 had planned for Bundles to refer to Presets that ship with the app, as `create@1` does, and to store only their changes. That kept URLs short, but every released Preset version would have had to stay in the app forever.

## Considered Options

- **Refer to an outside Preset from the Bundle's URL.** Rejected. A link would stop opening once the file was gone, and the app would fetch from a server the player didn't choose whenever they opened someone's link. It would also have to check that the file hadn't changed.
- **Keep copies of common Presets in the app, only to shorten links.** This is the one way found to bring a Bundle of vanilla Minecraft and Create under 2,000 characters (about 600 to 900 in a test). Rejected by the owner: Presets stay outside the app.
- **Copy only the Recipes a Flowsheet uses.** Rejected by the owner: a Bundle keeps the whole Preset.
- **Keep Flowsheets in a Preset too.** Rejected. Everyone who starts from it would get its author's plans. Copy link already shares a Bundle with its Flowsheets.

## Consequences

- Presets overlap: a mod's Preset repeats the vanilla Items its Recipes use. Items with the same ID become one, Tags with the same ID become one that has the Items of both, so a mod's Planks join vanilla's, and Recipes that are exactly alike are kept once. Where an Item or a Tag differs in anything else, such as its display name, the Preset whose URL comes first wins.
- A Bundle of vanilla Minecraft 1.21.1 and Create 6.0.11 has about 1,700 Items and 2,600 Recipes, and needs a shorter URL format (ADR-0015).
- A Preset file comes from a stranger. The app reads it as data only, checks every value as it does a URL's, accepts only `https`, sends no cookies, and stops reading past a size limit: in a test a 299 KB compressed file unpacked to 300 MB. A Content Security Policy keeps the page to its own scripts.
- The file's host must let other sites read it (CORS). `raw.githubusercontent.com`, GitHub Pages, and jsDelivr do; files attached to a GitHub release don't.
- When a Preset can't be fetched or read, the New Bundle popup says why under its URL, and the Bundle can't be created until the URL is fixed or removed.
