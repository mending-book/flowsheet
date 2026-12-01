import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { flowsheetsOf } from "./bundle";
import { Workspace } from "./design/Workspace";
import { CopyLink } from "./header/CopyLink";
import { FlowsheetMenu } from "./header/FlowsheetMenu";
import { RecentBundles } from "./recent/RecentBundles";
import type { RecentStore } from "./recent/recentBundles";
import { RecipeScreen } from "./recipes/RecipeScreen";
import { columnClass, headerButtonClass } from "./styles";
import { useBundleInUrl } from "./url/useBundleInUrl";

const views = ["workspace", "recipes"] as const;

/**
 * What fills the window under the header: the workspace, or, until the Items
 * grid replaces it, the Recipe screen. It is app state, not part of the URL
 * format; each browser history entry remembers it, so Back and Forward
 * return to it.
 */
type View = (typeof views)[number];

function isView(value: unknown): value is View {
	return (views as readonly unknown[]).includes(value);
}

/**
 * The app: a header across the top, and the workspace in the rest of the
 * window. The page itself doesn't scroll; the parts inside it do.
 */
export function App({
	recent,
	showRecent = false,
}: {
	recent: RecentStore;
	/** Whether the app opens with the Recent Bundles popup open. */
	showRecent?: boolean;
}) {
	const { t } = useTranslation();
	const [state, edit] = useBundleInUrl(recent);
	const [view, setView] = useState<View>("workspace");
	const [recentOpen, setRecentOpen] = useState(showRecent);
	/**
	 * The index of the Flowsheet the workspace shows, and how many times the
	 * player opened one, including by adding or deleting one, so each time the
	 * open Flowsheet starts with fresh forms. Like the view, it is app state,
	 * not part of the URL format.
	 */
	const [opened, setOpened] = useState({ index: 0, times: 0 });

	// A Bundle opened from the URL shows its first Flowsheet.
	useEffect(() => {
		if (state.status === "opening")
			setOpened((opened) => ({ ...opened, index: 0 }));
	}, [state.status]);

	/** Shows `to`, and remembers it in the current browser history entry. */
	const show = (to: View) => {
		setView(to);
		history.replaceState({ ...history.state, view: to }, "");
	};

	/**
	 * Opens or closes the Recent Bundles popup, and remembers it in the current
	 * browser history entry, like the view.
	 */
	const showRecentBundles = (open: boolean) => {
		setRecentOpen(open);
		history.replaceState({ ...history.state, recent: open }, "");
	};

	useEffect(() => {
		const restore = () => {
			const left: unknown = history.state?.view;
			if (isView(left)) setView(left);
			setRecentOpen(history.state?.recent === true);
		};
		window.addEventListener("popstate", restore);
		return () => window.removeEventListener("popstate", restore);
	}, []);

	const openFlowsheet = (index: number) => {
		setOpened((opened) => ({ index, times: opened.times + 1 }));
		show("workspace");
	};

	/**
	 * Opens the Bundle in `fragment`, or an empty Bundle for "", in a new
	 * browser history entry, on the workspace. Back returns to the Bundle
	 * before, and to the Recent Bundles popup when it was opened from there.
	 */
	const openBundle = (fragment: string) => {
		history.replaceState({ ...history.state, recent: recentOpen }, "");
		location.hash = fragment;
		setView("workspace");
		setRecentOpen(false);
		history.replaceState(
			{ ...history.state, view: "workspace", recent: false },
			"",
		);
	};

	const flowsheetIndex =
		state.status === "open"
			? Math.min(opened.index, flowsheetsOf(state.bundle).length - 1)
			: 0;

	return (
		<div className="flex h-dvh flex-col overflow-hidden break-keep">
			<header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2 sm:px-6">
				<h1 className="text-lg font-bold">{t("app.title")}</h1>
				{state.status === "open" && (
					<>
						<FlowsheetMenu
							bundle={state.bundle}
							edit={edit}
							current={flowsheetIndex}
							onOpen={openFlowsheet}
						/>
						{/* Until the Items grid replaces the Recipe screen (#51). */}
						<button
							type="button"
							onClick={() => show(view === "recipes" ? "workspace" : "recipes")}
							aria-pressed={view === "recipes"}
							className={`${headerButtonClass} aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent-ink`}
						>
							{t("app.recipes")}
						</button>
					</>
				)}
				<span className="flex-1" />
				{state.status === "open" && <CopyLink />}
				<button
					type="button"
					onClick={() => showRecentBundles(true)}
					className={headerButtonClass}
				>
					{t("app.recent")}
				</button>
			</header>
			<main className="flex min-h-0 flex-1 flex-col">
				{state.status === "undecodable" && (
					<div className="overflow-y-auto p-4 sm:p-8">
						<div
							role="alert"
							className={`${columnClass} space-y-2 rounded-xl border border-danger-line bg-danger-soft p-4`}
						>
							<p>{t("url.undecodable")}</p>
							<button
								type="button"
								// Opens an empty Bundle in a new history entry, so Back returns to the link.
								onClick={() => openBundle("")}
								className="text-accent-ink underline"
							>
								{t("url.startNew")}
							</button>
						</div>
					</div>
				)}
				{state.status === "open" && view === "workspace" && (
					<Workspace
						bundle={state.bundle}
						edit={edit}
						at={flowsheetIndex}
						timesOpened={opened.times}
					/>
				)}
				{state.status === "open" && view === "recipes" && (
					<div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
						<div className={columnClass}>
							<RecipeScreen bundle={state.bundle} edit={edit} />
						</div>
					</div>
				)}
			</main>
			{recentOpen && (
				<RecentBundles
					recent={recent}
					onOpen={openBundle}
					onClose={() => showRecentBundles(false)}
				/>
			)}
		</div>
	);
}
