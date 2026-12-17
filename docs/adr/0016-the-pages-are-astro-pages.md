---
status: accepted
---

# The app's pages are Astro pages, one folder each

The app was one page, `index.html`, built by Vite. Copy link's share links will open at a page of their own, `share/` under the app's address (#121), so the app is getting more than one page. GitHub Pages serves only files and has no server that could send a path to the app's page (ADR-0002), so each page must be a file at its own path. The owner wants the pages found from folders, as routing frameworks do, not listed by hand.

So the pages are Astro pages. Each file in `src/pages/` is built into the folder of its path: `index.astro` into `index.html`, and `share.astro` would go into `share/index.html`. A page holds one React component, which Astro renders only in the browser (`client:only`), as the app starts from the address bar, the browser's storage, and the player's languages. The app itself stays React.

The pages keep their Content Security Policy (ADR-0013): scripts and styles come only from the app's own files. Astro writes a few scripts into each page to start its React component, and puts their hashes in the policy. The policy is a `<meta http-equiv>` tag, as GitHub Pages can't send headers.

## Considered Options

- **Vite's multi-page build.** Each page is an HTML file at its path, listed by hand in Vite's config. Rejected by the owner: a framework should do the routing.
- **React Router as a library.** One page shows a route for each path. GitHub Pages would still need a copy of that page at each path, which the build would have to make.
- **React Router as a framework.** It writes scripts into each page and lets the policy allow them only by a nonce, which a server makes for each request.
- **Next.js, exported as files.** It writes start-up scripts into each page, and its hash support covers only script files, so the policy would have to allow any script in the page.

## Consequences

- The dev server serves the app at `/flowsheet/` too.
- `astro check`, which type checks `.astro` files, doesn't support TypeScript 7. So a page holds no logic; its React component does, and `tsc` checks that.
- Astro sends anonymous usage data from each machine that runs it until it is turned off there with `npx astro telemetry disable`.
