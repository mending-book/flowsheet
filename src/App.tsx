import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { DesignScreen } from "./design/DesignScreen";
import { RecipeScreen } from "./recipes/RecipeScreen";
import { tabClass } from "./styles";
import { useBundleInUrl } from "./url/useBundleInUrl";

/** Which screen is open. It is app state, not part of the URL format. */
type Screen = "recipes" | "design";

export function App() {
	const { t } = useTranslation();
	const [state, edit] = useBundleInUrl();
	const [screen, setScreen] = useState<Screen>("recipes");
	/**
	 * The index of the Flowsheet the Design screen shows. Like the screen, it is
	 * app state, not part of the URL format.
	 */
	const [openFlowsheet, setOpenFlowsheet] = useState(0);

	// A Bundle opened from the URL shows its first Flowsheet.
	useEffect(() => {
		if (state.status === "opening") setOpenFlowsheet(0);
	}, [state.status]);

	const tab = (to: Screen, label: string) => (
		<button
			type="button"
			onClick={() => setScreen(to)}
			aria-current={screen === to ? "page" : undefined}
			className={tabClass(screen === to)}
		>
			{label}
		</button>
	);

	return (
		<main className="mx-auto max-w-3xl space-y-8 p-4 break-keep sm:p-8">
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
				<>
					<nav
						aria-label={t("app.screens")}
						className="flex gap-2 border-b border-gray-300"
					>
						{tab("recipes", t("app.recipes"))}
						{tab("design", t("app.design"))}
					</nav>
					{screen === "recipes" ? (
						<RecipeScreen bundle={state.bundle} edit={edit} />
					) : (
						<DesignScreen
							bundle={state.bundle}
							edit={edit}
							openFlowsheet={openFlowsheet}
							onOpenFlowsheet={setOpenFlowsheet}
						/>
					)}
				</>
			)}
		</main>
	);
}
