---
status: accepted
---

# The URL format is versioned and readable forever

The URL is the only copy of a Bundle (ADR-0002), so every URL the app has ever produced must keep opening. Each URL starts with a format version. The app keeps one internal representation of a Bundle, plus one decoder per released format version that turns that format into the current internal representation. When the internal representation changes, we update the decoders. Old URLs never change.

Presets follow the same rule. A Bundle refers to a Preset by name and version (such as `create@1`) and stores only its own changes on top of it. A released Preset version never changes: a fix ships as a new version.

The app's address is part of every URL too. Once URLs have been saved, the app must stay at that address, or the old address must redirect to the new one.

## Considered Options

- **Copy Preset contents into every URL.** Rejected. The vanilla crafting-table recipes alone come to about 22,500 URL characters after compression.
- **Write the internal representation straight into the URL.** Rejected. Then every change to the internal representation would either break old URLs or force the app to keep old internal models alive.
