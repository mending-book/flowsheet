import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle } from "../bundle";
import { EditableName } from "../EditableName";

/** The size and weight of the Bundle's name. */
const nameClass = "text-[17px]/7 font-semibold";

/**
 * What a phone's name and menu each take of the row they share: half of it,
 * or less when that is more than they need, leaving the rest to the other.
 */
const shareClass = "min-w-0 flex-1 max-w-max";

/**
 * The open Bundle's place in the header: its name, or a faint "Untitled
 * Bundle" while it has none, then a "/" before the Flowsheet menu. On a
 * computer a divider sets it apart from the app's name, and the player
 * renames the Bundle by clicking its name; a long name is cut short at 224
 * pixels, as the Flowsheet menu cuts its own. A phone only shows the name.
 * When the name and the menu don't both fit there, each is cut short, and
 * with no menu, as before the Bundle has a Flowsheet, there is no "/" either.
 */
export function BundleTitle({
	bundle,
	phone,
	onRename,
	children: menu,
}: {
	bundle: Bundle;
	phone: boolean;
	onRename: (name: string) => void;
	/** The Flowsheet menu, after the "/". */
	children?: ReactNode;
}) {
	const { t } = useTranslation();
	const name = bundle.name.trim();
	const unnamed = t("app.untitledBundle");
	const slash = (
		<span aria-hidden="true" className="shrink-0 text-[17px]/7 text-faint">
			{t("app.separator")}
		</span>
	);

	if (phone) {
		// The Flowsheet menu doesn't show on a phone until there is a Flowsheet.
		const hasMenu = bundle.flowsheets.length > 0;
		return (
			<div className="flex min-w-0 items-center gap-x-3">
				<span
					className={`${shareClass} truncate ${nameClass} ${
						name ? "" : "text-faint"
					}`}
				>
					{name || unnamed}
				</span>
				{hasMenu && slash}
				{hasMenu && <div className={shareClass}>{menu}</div>}
			</div>
		);
	}

	return (
		<>
			<span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
			<EditableName
				name={bundle.name}
				unnamed={unnamed}
				muteUnnamed
				label={t("app.bundleName")}
				textClass={nameClass}
				// 224 pixels of text, as in the Flowsheet menu, and the name's border and padding.
				className="max-w-[238px] min-w-0"
				onRename={onRename}
			/>
			{slash}
			{menu}
		</>
	);
}
