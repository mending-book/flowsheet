---
status: accepted
---

# The URL format is versioned and readable forever

The URL is the only copy of a Bundle (ADR-0002), so every URL the app has ever produced must keep opening. Each URL starts with a format version. The app keeps one internal representation of a Bundle, plus one decoder per released format version that turns that format into the current internal representation. When the internal representation changes, we update the decoders. Old URLs never change.

A Bundle that started from Presets holds a copy of them, not a reference to them, so this is true of it too (ADR-0013).

The app's address is part of every URL too. Once URLs have been saved, the app must stay at that address, or the old address must redirect to the new one.

## Considered Options

- **Write the internal representation straight into the URL.** Rejected. Then every change to the internal representation would either break old URLs or force the app to keep old internal models alive.
