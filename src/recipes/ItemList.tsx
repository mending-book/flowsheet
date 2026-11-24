import { useTranslation } from "react-i18next";
import type { Item, ItemId } from "../bundle";
import { fieldClass } from "./styles";

/** The Bundle's Items, each with a display name the player can change. */
export function ItemList({
	items,
	onRename,
}: {
	items: Item[];
	onRename: (id: ItemId, name: string) => void;
}) {
	const { t } = useTranslation();
	if (items.length === 0) return null;

	return (
		<section aria-labelledby="items-heading" className="space-y-2">
			<h2 id="items-heading" className="text-xl font-semibold">
				{t("items.heading")}
			</h2>
			<p className="text-sm text-gray-600">{t("items.hint")}</p>
			<table className="w-full text-left text-sm">
				<thead>
					<tr className="border-b border-gray-300">
						<th className="py-1 pr-4 font-medium">{t("items.id")}</th>
						<th className="py-1 font-medium">{t("items.name")}</th>
					</tr>
				</thead>
				<tbody>
					{items.map((item) => (
						<tr key={item.id} className="border-b border-gray-100">
							<td className="py-1 pr-4 font-mono break-all">{item.id}</td>
							<td className="py-1">
								<input
									value={item.name}
									onChange={(event) => onRename(item.id, event.target.value)}
									placeholder={item.id}
									aria-label={t("items.nameOf", { id: item.id })}
									className={`${fieldClass()} w-full`}
								/>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}
