import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig(({ command, isPreview }) => ({
	// GitHub Pages serves the app at https://mending-book.github.io/flowsheet/
	// (docs/releasing.md). The dev server stays at the root.
	base: command === "build" || isPreview ? "/flowsheet/" : "/",
	plugins: [react(), tailwindcss()],
	test: {
		// Claude Code session worktrees in .claude/worktrees/ hold whole copies of
		// the repo; without this, `npm test` also runs their in-progress tests.
		exclude: [...configDefaults.exclude, "**/.claude/**"],
		// Tests read the color tokens in index.css; other CSS stays empty in tests.
		css: { include: [/\/index\.css/] },
	},
}));
