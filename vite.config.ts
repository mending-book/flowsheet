import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * The built page's Content Security Policy. A Preset comes from a stranger's
 * server (ADR-0013), so scripts, workers, and styles come only from the app's
 * own files, and only fetching may reach any `https` site. The styles React
 * and React Flow set on elements aren't stylesheets, so the policy lets them
 * be.
 */
const contentSecurityPolicy = [
	"default-src 'self'",
	"script-src 'self'",
	"worker-src 'self'",
	"style-src 'self'",
	"connect-src 'self' https:",
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'none'",
].join("; ");

/**
 * Puts the policy in a `<meta http-equiv>` tag at the top of the built
 * `index.html`, as GitHub Pages can't send headers. Only the build has it:
 * Vite's dev server runs inline scripts, which it would block.
 */
function contentSecurityPolicyTag(): Plugin {
	return {
		name: "content-security-policy",
		apply: "build",
		transformIndexHtml: () => [
			{
				tag: "meta",
				attrs: {
					"http-equiv": "Content-Security-Policy",
					content: contentSecurityPolicy,
				},
				injectTo: "head-prepend",
			},
		],
	};
}

/**
 * Copies the built `index.html` to `share/index.html`, where share links open
 * (ADR-0015): GitHub Pages serves a folder's `index.html`, and can't send
 * another path to the app's page. The page loads its scripts by absolute
 * paths, so the copy works there too. The dev server sends every path to it.
 */
function sharePage(): Plugin {
	return {
		name: "share-page",
		apply: "build",
		enforce: "post",
		generateBundle(_, bundle) {
			const page = bundle["index.html"];
			if (page?.type !== "asset") {
				throw new Error("The build has no index.html");
			}
			this.emitFile({
				type: "asset",
				fileName: "share/index.html",
				source: page.source,
			});
		},
	};
}

export default defineConfig(({ command, isPreview }) => ({
	// GitHub Pages serves the app at https://mending-book.github.io/flowsheet/
	// (docs/releasing.md). The dev server stays at the root.
	base: command === "build" || isPreview ? "/flowsheet/" : "/",
	plugins: [react(), tailwindcss(), contentSecurityPolicyTag(), sharePage()],
	test: {
		// Claude Code session worktrees in .claude/worktrees/ hold whole copies of
		// the repo; without this, `npm test` also runs their in-progress tests.
		exclude: [...configDefaults.exclude, "**/.claude/**"],
		// Tests read the color tokens in index.css; other CSS stays empty in tests.
		css: { include: [/\/index\.css/] },
	},
}));
