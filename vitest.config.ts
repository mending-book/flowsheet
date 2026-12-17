import { configDefaults, defineConfig } from "vitest/config";

// The tests don't need Astro: they run the app's code, not its pages.
export default defineConfig({
	test: {
		// Claude Code session worktrees in .claude/worktrees/ hold whole copies of
		// the repo; without this, `npm test` also runs their in-progress tests.
		exclude: [...configDefaults.exclude, "**/.claude/**"],
		// Tests read the color tokens in index.css; other CSS stays empty in tests.
		css: { include: [/\/index\.css/] },
	},
});
