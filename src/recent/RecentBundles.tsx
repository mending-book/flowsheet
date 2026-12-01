import {
	type MouseEvent,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";
import { useTranslation } from "react-i18next";
import type { Bundle } from "../bundle";
import { PlusGlyph } from "../glyphs";
import { Popup } from "../Popup";
import { buttonClass, primaryButtonClass } from "../styles";
import { decodeBundle } from "../url/codec";
import { describeRecent } from "./describeRecent";
import { maxRecent, type RecentEntry, type RecentStore } from "./recentBundles";

/**
 * The Recent Bundles popup: the Bundles this browser opened or edited most
 * recently, to open again or remove from the list, and + New Bundle.
 */
export function RecentBundles({
	recent,
	onOpen,
	onClose,
}: {
	recent: RecentStore;
	/**
	 * Opens the Bundle in `fragment` in this tab, when the player picks it from
	 * the list, or an empty Bundle for "".
	 */
	onOpen: (fragment: string) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { list, current } = useSyncExternalStore(
		recent.subscribe,
		recent.snapshot,
		recent.snapshot,
	);

	return (
		<Popup
			title={t("recent.heading")}
			onClose={onClose}
			actions={
				<button
					type="button"
					onClick={() => onOpen("")}
					className={`${primaryButtonClass} flex min-h-9 items-center gap-1`}
				>
					<PlusGlyph />
					{t("recent.newBundle")}
				</button>
			}
		>
			<p className="text-sm text-muted">
				{list.length === 0
					? t("recent.empty")
					: t("recent.hint", { max: maxRecent })}
			</p>
			{list.length > 0 && (
				<ul className="divide-y divide-line rounded-xl border border-line">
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
		</Popup>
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
						className="block min-h-6 font-semibold text-accent-ink hover:underline"
					>
						{title}
					</a>
				)}
				<p className="text-sm text-muted">
					{contents ? t("recent.details", { contents, edited }) : edited}
				</p>
			</div>
			{isOpen ? (
				<span className="rounded-full bg-target-soft px-2 py-0.5 text-xs font-semibold text-target">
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
