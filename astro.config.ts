import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
	// GitHub Pages serves the app at https://mending-book.github.io/flowsheet/
	// (docs/releasing.md), and so does the dev server. Each page is a folder's
	// index.html, so its address ends in a slash.
	site: "https://mending-book.github.io",
	base: "/flowsheet/",
	trailingSlash: "always",
	integrations: [react()],
	/**
	 * The pages' Content Security Policy. A Preset comes from a stranger's server
	 * (ADR-0013), so scripts, workers, and styles come only from the app's own
	 * files, and only fetching may reach any `https` site. The styles React and
	 * React Flow set on elements aren't stylesheets, so the policy lets them be.
	 *
	 * Astro puts it in a `<meta http-equiv>` tag on each built page, as GitHub
	 * Pages can't send headers, with the hashes of the scripts it writes into the
	 * page (ADR-0016). The dev server has none.
	 */
	security: {
		csp: {
			scriptDirective: { resources: ["'self'"] },
			styleDirective: { resources: ["'self'"] },
			directives: [
				"default-src 'self'",
				"worker-src 'self'",
				"connect-src 'self' https:",
				"object-src 'none'",
				"base-uri 'none'",
				"form-action 'none'",
			],
		},
	},
	// A stylesheet written into the page would need a hash too.
	build: { inlineStylesheets: "never" },
	devToolbar: { enabled: false },
	vite: { plugins: [tailwindcss()] },
});
