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
import { savePreset } from "../preset/savePreset";
import { buttonClass, primaryButtonClass } from "../styles";
import { decodeBundle } from "../url/codec";
import { addressHref } from "../url/paths";
import { describeRecent } from "./describeRecent";
import { howLongAgo } from "./howLongAgo";
import type { RecentEntry, RecentStore } from "./recentBundles";

/**
 * The Recent Bundles popup: the Bundles this browser opened or edited most
 * recently, to open again or remove from the list, and + New Bundle. The open
 * one can be saved as a Preset instead. With no Bundle to list, it holds only
 * + New Bundle.
 */
export function RecentBundles({
	recent,
	onOpen,
	onNew,
	onClose,
}: {
	recent: RecentStore;
	/** Opens the Bundle in `fragment` in this tab, when the player picks it from the list. */
	onOpen: (fragment: string) => void;
	/** Sets up a new Bundle: + New Bundle. */
	onNew: () => void;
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
					onClick={onNew}
					className={`${primaryButtonClass} flex min-h-9 items-center gap-1`}
				>
					<PlusGlyph />
					{t("recent.newBundle")}
				</button>
			}
		>
			{list.length > 0 && (
				<ul className="space-y-2">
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
		time: howLongAgo(entry.edited, Date.now(), i18n),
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

	return (
		<div
			className={`group relative flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-lg border border-line px-4 py-3 ${
				isOpen ? "" : "hover:bg-hover"
			}`}
		>
			<div className="min-w-0">
				{isOpen ? (
					<p className="min-h-6 font-semibold">{title}</p>
				) : (
					<a
						href={addressHref(entry.fragment)}
						onClick={open}
						// The link covers the whole row, so a click anywhere on it opens the
						// Bundle; Remove sits above it.
						className="block min-h-6 font-semibold text-accent-ink group-hover:underline after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
					>
						{title}
					</a>
				)}
				<p className="text-sm text-muted">
					{contents ? t("recent.details", { contents, edited }) : edited}
				</p>
			</div>
			{isOpen ? (
				<div className="flex items-center gap-3">
					<span className="rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">
						{t("recent.isOpen")}
					</span>
					<button
						type="button"
						onClick={() => bundle && savePreset(bundle)}
						// Until it is decoded, there is no Bundle to save.
						disabled={!bundle}
						className={buttonClass}
					>
						{t("recent.saveAsPreset")}
					</button>
				</div>
			) : (
				<button
					type="button"
					onClick={onRemove}
					// Until it is decoded, the Bundle has no name for the button's label.
					disabled={bundle === undefined}
					aria-label={t("recent.removeOf", { bundle: title })}
					className={`${buttonClass} relative`}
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
