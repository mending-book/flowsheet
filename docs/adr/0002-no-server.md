---
status: accepted
---

# No server: the URL is the document

Flowsheet has no server and no accounts. A Bundle lives in the URL. Opening a URL opens its Bundle, and every edit rewrites the URL, so bookmarking or copying the URL saves the work, and sending it shares the work. The data sits in the URL's `#` fragment, which browsers never send to a server. The browser keeps only a list of recently opened URLs, so closing a tab doesn't lose work. We want to release the app publicly without running a backend or handling logins. The cost is long URLs, and no sync across devices beyond passing the URL along.

When someone edits a Bundle they opened from your URL, only their URL changes and yours stays as it was. So there is no import or merge step: opening a URL and editing it is how you make your own copy.

## Considered Options

- **Accounts with server-side storage.** Rejected for now. It means running a backend and storing user data.
- **Keep the working copy in browser storage, and build the URL only when the user presses Share** (opening a URL copies its Bundle into browser storage). This is the fallback if re-encoding the URL on every edit turns out to be slow. It isn't needed now: compressing about 390 KB of recipe JSON took a few milliseconds when measured.
- **Sharing by file.** Deferred.
