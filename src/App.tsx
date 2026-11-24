import { useTranslation } from "react-i18next";

export function App() {
	const { t } = useTranslation();

	return (
		<main className="mx-auto max-w-3xl p-8">
			<h1 className="text-3xl font-bold">{t("app.title")}</h1>
		</main>
	);
}
