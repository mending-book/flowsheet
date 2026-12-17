# Releasing

The app is served by GitHub Pages at <https://mending-book.github.io/flowsheet/>. The Deploy workflow (`.github/workflows/deploy.yml`) checks, builds and deploys it each time a full GitHub Release is published. Pre-releases and pushes to main don't deploy. Changing a pre-release to a full release deploys it.

To try a build under the `/flowsheet/` path before releasing, run `npm run build`, then `npm run preview`, and open <http://localhost:4321/flowsheet/>. The dev server, `npm run dev`, serves under that path too.

## Steps only a person can do

Do these once, in this order, before the first release.

1. **Make the repository public.** Settings → General → Danger Zone → Change visibility. GitHub Pages needs a public repository on the organization's Free plan.
2. **Let GitHub Actions deploy to Pages.**
   - Settings → Pages → Build and deployment → Source: **GitHub Actions**.
   - Settings → Environments → `github-pages` → Deployment branches and tags: add a rule of type **Tag** that matches the release tags, such as `v*` for `v1.0.0`. A release deploys from its tag, and this environment allows only the default branch to start with. Without the rule, the Deploy job stops with "Tag … is not allowed to deploy to github-pages due to environment protection rules".
3. **Publish the first release.** It had to wait until URL format version 1 was frozen, which #18 did. Releases → Draft a new release, create a tag on main, leave "Set as a pre-release" unchecked, and publish.

## After the first release

From the first release on, the app's address and URL format version 1 are permanent (ADR-0004). Every saved URL starts with `https://mending-book.github.io/flowsheet/`, so don't rename or transfer the repository, and don't move the app to another address unless the old one redirects to it.

A release also freezes a URL format version that it is the first to have. The next one freezes version 2 and share-link format version 1, with the `share/` path: once it is out, say so at the top of `src/url/v2Samples.test.ts` and `src/url/share/v1Samples.test.ts`, and in `AGENTS.md`.
