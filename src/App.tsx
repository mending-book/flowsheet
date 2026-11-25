import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { DesignScreen } from "./design/DesignScreen";
import { RecentScreen } from "./recent/RecentScreen";
import type { RecentStore } from "./recent/recentBundles";
import { RecipeScreen } from "./recipes/RecipeScreen";
import { columnClass, tabClass } from "./styles";
import { useBundleInUrl } from "./url/useBundleInUrl";

const screens = ["recipes", "design", "recent"] as const;

/**
 * Which screen is open. It is app state, not part of the URL format; each
 * browser history entry remembers it, so Back and Forward return to it.
 */
export type Screen = (typeof screens)[number];

function isScreen(value: unknown): value is Screen {
	return (screens as readonly unknown[]).includes(value);
}

export function App({
	recent,
	firstScreen = "recipes",
}: {
	recent: RecentStore;
	firstScreen?: Screen;
}) {
	const { t } = useTranslation();
	const [state, edit] = useBundleInUrl(recent);
	const [screen, setScreen] = useState<Screen>(firstScreen);
	/**
	 * The index of the Flowsheet the Design screen shows. Like the screen, it is
	 * app state, not part of the URL format.
	 */
	const [openFlowsheet, setOpenFlowsheet] = useState(0);

	// A Bundle opened from the URL shows its first Flowsheet.
	useEffect(() => {
		if (state.status === "opening") setOpenFlowsheet(0);
	}, [state.status]);

	/** Shows `to`, and remembers it in the current browser history entry. */
	const show = (to: Screen) => {
		setScreen(to);
		history.replaceState({ ...history.state, screen: to }, "");
	};

	useEffect(() => {
		const restore = () => {
			const left: unknown = history.state?.screen;
			if (isScreen(left)) setScreen(left);
		};
		window.addEventListener("popstate", restore);
		return () => window.removeEventListener("popstate", restore);
	}, []);

	/**
	 * Opens a Bundle from the Recent Bundles in a new history entry, on the
	 * Recipe screen. Back returns to the list.
	 */
	const openRecent = (fragment: string) => {
		history.replaceState({ ...history.state, screen: "recent" }, "");
		location.hash = fragment;
		show("recipes");
	};

	const tab = (to: Screen, label: string) => (
		<button
			type="button"
			onClick={() => show(to)}
			aria-current={screen === to ? "page" : undefined}
			className={tabClass(screen === to)}
		>
			{label}
		</button>
	);

	return (
		<main className="space-y-8 p-4 break-keep sm:p-8">
			<div className={`${columnClass} space-y-8`}>
				<h1 className="text-3xl font-bold">{t("app.title")}</h1>
				{state.status === "undecodable" && (
					<div
						role="alert"
						className="space-y-2 rounded-lg border border-red-300 bg-red-50 p-4"
					>
						<p>{t("url.undecodable")}</p>
						<button
							type="button"
							// Opens an empty Bundle in a new history entry, so Back returns to the link.
							onClick={() => {
								location.hash = "";
							}}
							className="text-blue-700 underline"
						>
							{t("url.startNew")}
						</button>
					</div>
				)}
				{state.status === "open" && (
					<nav
						aria-label={t("app.screens")}
						className="flex gap-2 border-b border-gray-300"
					>
						{tab("recipes", t("app.recipes"))}
						{tab("design", t("app.design"))}
						{tab("recent", t("app.recent"))}
					</nav>
				)}
			</div>
			{state.status === "open" && screen === "recipes" && (
				<div className={columnClass}>
					<RecipeScreen bundle={state.bundle} edit={edit} />
				</div>
			)}
			{state.status === "open" && screen === "design" && (
				// The Design screen keeps its own content in the column, so its graph can be wider.
				<DesignScreen
					bundle={state.bundle}
					edit={edit}
					openFlowsheet={openFlowsheet}
					onOpenFlowsheet={setOpenFlowsheet}
				/>
			)}
			{state.status === "open" && screen === "recent" && (
				<div className={columnClass}>
					<RecentScreen recent={recent} onOpen={openRecent} />
				</div>
			)}
		</main>
	);
}
