import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DesignScreen } from "./design/DesignScreen";
import { RecipeScreen } from "./recipes/RecipeScreen";
import { columnClass } from "./styles";
import { useBundleInUrl } from "./url/useBundleInUrl";

/** Which screen is open. It is app state, not part of the URL format. */
type Screen = "recipes" | "design";

export function App() {
	const { t } = useTranslation();
	const [state, edit] = useBundleInUrl();
	const [screen, setScreen] = useState<Screen>("recipes");

	const tab = (to: Screen, label: string) => (
		<button
			type="button"
			onClick={() => setScreen(to)}
			aria-current={screen === to ? "page" : undefined}
			className={`-mb-px border-b-2 px-3 py-2 font-medium ${
				screen === to
					? "border-blue-600 text-blue-700"
					: "border-transparent text-gray-600 hover:text-gray-900"
			}`}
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
					</nav>
				)}
			</div>
			{state.status === "open" &&
				(screen === "recipes" ? (
					<div className={columnClass}>
						<RecipeScreen bundle={state.bundle} edit={edit} />
					</div>
				) : (
					// The Design screen keeps its own content in the column, so its graph can be wider.
					<DesignScreen bundle={state.bundle} edit={edit} />
				))}
		</main>
	);
}
