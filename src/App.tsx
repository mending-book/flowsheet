import { useTranslation } from "react-i18next";
import { RecipeScreen } from "./recipes/RecipeScreen";
import { useBundleInUrl } from "./url/useBundleInUrl";

export function App() {
	const { t } = useTranslation();
	const [state, edit] = useBundleInUrl();

	return (
		<main className="mx-auto max-w-3xl space-y-8 p-4 sm:p-8">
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
				<RecipeScreen bundle={state.bundle} edit={edit} />
			)}
		</main>
	);
}
