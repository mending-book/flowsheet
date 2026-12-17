import { fileURLToPath } from "node:url";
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
 * Puts the policy in a `<meta http-equiv>` tag at the top of each built page,
 * as GitHub Pages can't send headers. Only the build has it:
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

export default defineConfig(({ command, isPreview }) => ({
	// GitHub Pages serves the app at https://mending-book.github.io/flowsheet/
	// (docs/releasing.md). The dev server stays at the root.
	base: command === "build" || isPreview ? "/flowsheet/" : "/",
	plugins: [react(), tailwindcss(), contentSecurityPolicyTag()],
	build: {
		rolldownOptions: {
			// The app's page, and the page share links open (ADR-0015).
			input: [
				fileURLToPath(new URL("index.html", import.meta.url)),
				fileURLToPath(new URL("share/index.html", import.meta.url)),
			],
		},
	},
	test: {
		// Claude Code session worktrees in .claude/worktrees/ hold whole copies of
		// the repo; without this, `npm test` also runs their in-progress tests.
		exclude: [...configDefaults.exclude, "**/.claude/**"],
		// Tests read the color tokens in index.css; other CSS stays empty in tests.
		css: { include: [/\/index\.css/] },
	},
}));
