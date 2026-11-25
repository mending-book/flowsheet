import {
	type MouseEvent,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";
import { useTranslation } from "react-i18next";
import type { Bundle } from "../bundle";
import { buttonClass } from "../styles";
import { decodeBundle } from "../url/codec";
import { describeRecent } from "./describeRecent";
import { maxRecent, type RecentEntry, type RecentStore } from "./recentBundles";

/**
 * The Recent Bundles screen: the Bundles this browser opened or edited most
 * recently, to open again or remove from the list.
 */
export function RecentScreen({
	recent,
	onOpen,
}: {
	recent: RecentStore;
	/** Opens the Bundle in `fragment` in this tab, when the player picks it from the list. */
	onOpen: (fragment: string) => void;
}) {
	const { t } = useTranslation();
	const { list, current } = useSyncExternalStore(
		recent.subscribe,
		recent.snapshot,
		recent.snapshot,
	);

	return (
		<section aria-labelledby="recent-heading" className="space-y-3">
			<h2 id="recent-heading" className="text-xl font-semibold">
				{t("recent.heading")}
			</h2>
			<p className="text-sm text-gray-600">
				{list.length === 0
					? t("recent.empty")
					: t("recent.hint", { max: maxRecent })}
			</p>
			{list.length > 0 && (
				<ul className="divide-y divide-gray-300 rounded-lg border border-gray-300">
					{list.map((entry) => (
						<li key={entry.fragment}>
							<RecentRow
								entry={entry}
								isOpen={entry.fragment === current}
								onOpen={() => onOpen(entry.fragment)}
								onRemove={() => recent.remove(entry.fragment)}
							/>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function RecentRow({
	entry,
	isOpen,
	onOpen,
	onRemove,
}: {
	entry: RecentEntry;
	/** Whether it is the Bundle open in this tab. */
	isOpen: boolean;
	onOpen: () => void;
	onRemove: () => void;
}) {
	const { t, i18n } = useTranslation();
	const bundle = useDecoded(entry.fragment);
	const { title, contents } =
		bundle === undefined
			? { title: "", contents: "" }
			: bundle === null
				? { title: t("recent.undecodable"), contents: "" }
				: describeRecent(bundle, t);
	const edited = t("recent.edited", {
		time: formatTime(entry.edited, i18n.language),
	});

	const open = (event: MouseEvent) => {
		// A click that opens the link in another tab or window leaves this tab as it is.
		if (
			event.button === 0 &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.shiftKey &&
			!event.altKey
		) {
			event.preventDefault();
			onOpen();
		}
	};

	const remove = () => {
		if (window.confirm(t("recent.confirmRemove", { bundle: title }))) {
			onRemove();
		}
	};

	return (
		<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
			<div className="min-w-0">
				{isOpen ? (
					<p className="min-h-6 font-semibold">{title}</p>
				) : (
					<a
						href={`#${entry.fragment}`}
						onClick={open}
						className="block min-h-6 font-semibold text-blue-700 hover:underline"
					>
						{title}
					</a>
				)}
				<p className="text-sm text-gray-600">
					{contents ? t("recent.details", { contents, edited }) : edited}
				</p>
			</div>
			{isOpen ? (
				<span className="text-sm font-medium text-gray-600">
					{t("recent.isOpen")}
				</span>
			) : (
				<button
					type="button"
					onClick={remove}
					// Until it is decoded, the Bundle has no name to confirm with.
					disabled={bundle === undefined}
					aria-label={t("recent.removeOf", { bundle: title })}
					className={buttonClass}
				>
					{t("recent.remove")}
				</button>
			)}
		</div>
	);
}

/** The Bundle in `fragment`: undefined while it is decoded, null when it can't be. */
function useDecoded(fragment: string): Bundle | null | undefined {
	const [decoded, setDecoded] = useState<{
		fragment: string;
		bundle: Bundle | null;
	}>();
	useEffect(() => {
		let active = true;
		decodeBundle(fragment).then(
			(bundle) => {
				if (active) setDecoded({ fragment, bundle });
			},
			(error: unknown) => {
				console.error(error);
				if (active) setDecoded({ fragment, bundle: null });
			},
		);
		return () => {
			active = false;
		};
	}, [fragment]);
	return decoded?.fragment === fragment ? decoded.bundle : undefined;
}

/** A date and time such as "Nov 25, 2:03 PM", with the year when it isn't this year's. */
function formatTime(time: number, language: string): string {
	const date = new Date(time);
	const thisYear = date.getFullYear() === new Date().getFullYear();
	return new Intl.DateTimeFormat(language, {
		...(thisYear ? {} : { year: "numeric" }),
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date);
}
