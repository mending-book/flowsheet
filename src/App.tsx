import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addFlowsheet,
	deleteFlowsheet,
	emptyBundle,
	renameBundle,
} from "./bundle";
import { Workspace } from "./design/Workspace";
import type { CreatedFlowsheet } from "./flowsheets/flowsheetDraft";
import { NewFlowsheetPopup } from "./flowsheets/NewFlowsheetPopup";
import { BundleTitle } from "./header/BundleTitle";
import { CopyLink } from "./header/CopyLink";
import { FlowsheetMenu } from "./header/FlowsheetMenu";
import type { Preset } from "./preset/preset";
import { RecentBundles } from "./recent/RecentBundles";
import type { RecentStore } from "./recent/recentBundles";
import { columnClass, headerButtonClass } from "./styles";
import { encodeBundle } from "./url/codec";
import { addressHref } from "./url/paths";
import { useBundleInUrl } from "./url/useBundleInUrl";
import { useFlowsheetNames } from "./useFlowsheetNames";
import { usePhone } from "./usePhone";

/**
 * The app: a header across the top, with the open Bundle's name, and the
 * workspace in the rest of the window. The bare address, with no Bundle in
 * the URL, shows only the header, under the Recent Bundles popup. The page
 * itself doesn't scroll; the parts inside it do. On a phone the app is for
 * reading the open Flowsheet: the header only switches Flowsheets and copies
 * the link, and Recent Bundles and the New Flowsheet and New Bundle popups
 * don't show.
 */
export function App({
	recent,
	showRecent = false,
}: {
	recent: RecentStore;
	/** Whether the app opens with the Recent Bundles popup open, as it does at the bare address. */
	showRecent?: boolean;
}) {
	const { t } = useTranslation();
	const { numberedName } = useFlowsheetNames();
	const [state, edit] = useBundleInUrl(recent);
	const phone = usePhone();
	// A phone doesn't show Recent Bundles, so it doesn't start on them either.
	const [recentOpen, setRecentOpen] = useState(showRecent && !phone);
	/**
	 * The index of the Flowsheet the workspace shows, and how many times the
	 * player opened one, including by adding or deleting one, so each time the
	 * open Flowsheet starts with fresh forms. It is app state, not part of the
	 * URL format.
	 */
	const [opened, setOpened] = useState({ index: 0, times: 0 });
	/** Whether the New Flowsheet popup is open. */
	const [settingUpFlowsheet, setSettingUpFlowsheet] = useState(false);
	/**
	 * Whether the New Bundle popup is open: in place of Recent Bundles, or over
	 * a link that can't be opened.
	 */
	const [settingUpBundle, setSettingUpBundle] = useState(false);
	/** The graph area, where Copy link says it copied; null on a phone, which has none. */
	const [graphArea, setGraphArea] = useState<HTMLElement | null>(null);

	// A Bundle opened from the URL shows its first Flowsheet.
	useEffect(() => {
		if (state.status === "opening")
			setOpened((opened) => ({ ...opened, index: 0 }));
	}, [state.status]);

	// A Bundle with no Flowsheet opens with the New Flowsheet popup, to set one
	// up. Only a Bundle just opened is unedited.
	useEffect(() => {
		if (state.status === "open" && !state.edited)
			setSettingUpFlowsheet(state.bundle.flowsheets.length === 0);
	}, [state]);

	/**
	 * Opens or closes the Recent Bundles popup, and remembers it in the current
	 * browser history entry, so Back and Forward return to it.
	 */
	const showRecentBundles = (open: boolean) => {
		setRecentOpen(open);
		history.replaceState({ ...history.state, recent: open }, "");
	};

	useEffect(() => {
		// The bare address opens with Recent Bundles, unless the player closed them there.
		const restore = () => {
			setRecentOpen(history.state?.recent ?? location.hash === "");
			setSettingUpBundle(false);
		};
		window.addEventListener("popstate", restore);
		return () => window.removeEventListener("popstate", restore);
	}, []);

	const openFlowsheet = (index: number) =>
		setOpened((opened) => ({ index, times: opened.times + 1 }));

	/**
	 * Opens the Bundle in `fragment` in a new browser history entry. Back
	 * returns to the page before, and to the Recent Bundles popup when it was
	 * opened from there.
	 */
	const openBundle = (fragment: string) => {
		history.replaceState({ ...history.state, recent: recentOpen }, "");
		// At a share link that couldn't be opened, this also leaves its path.
		location.href = addressHref(fragment);
		showRecentBundles(false);
	};

	/**
	 * Opens a new Bundle set up in the New Bundle popup: named by its Name,
	 * holding everything in its Presets, `fromPresets`, and an unnamed Flowsheet
	 * with the mode and Targets set up there. Nothing in it says where it came
	 * from.
	 */
	const createBundle = async (
		{ setup, newItems }: CreatedFlowsheet,
		fromPresets: Preset,
	) => {
		try {
			const named = renameBundle(
				{ ...emptyBundle, ...fromPresets },
				setup.name,
			);
			openBundle(
				await encodeBundle(
					addFlowsheet(named, { ...setup, name: "" }, newItems),
				),
			);
			setSettingUpBundle(false);
		} catch (error) {
			console.error(error);
		}
	};

	const flowsheetIndex =
		state.status === "open"
			? Math.max(0, Math.min(opened.index, state.bundle.flowsheets.length - 1))
			: 0;

	/**
	 * Deletes the Flowsheet at `index`. Deleting the open one opens the one before
	 * it, or the new first one; deleting another keeps the open one open, forms
	 * and all.
	 */
	const deleteFlowsheetAt = (index: number) => {
		edit((bundle) => deleteFlowsheet(bundle, index));
		if (index === flowsheetIndex) openFlowsheet(Math.max(0, index - 1));
		else if (index < flowsheetIndex)
			setOpened((opened) => ({ ...opened, index: flowsheetIndex - 1 }));
	};

	return (
		<div className="flex h-dvh flex-col overflow-hidden break-keep">
			<header
				className={`flex shrink-0 items-center gap-x-3 border-b border-line bg-surface px-4 sm:px-6 ${
					// On a phone, one row 56 pixels tall, where the Flowsheet menu
					// shrinks to fit.
					phone ? "h-14" : "min-h-14 flex-wrap gap-y-2 py-2"
				}`}
			>
				{/* A phone leaves the app's name out beside a Bundle's, so neither is cut short. */}
				<h1
					className={`text-lg font-bold ${
						phone && state.status === "open" ? "sr-only" : ""
					}`}
				>
					{t("app.title")}
				</h1>
				{state.status === "open" && (
					<BundleTitle
						bundle={state.bundle}
						phone={phone}
						onRename={(name) => edit((bundle) => renameBundle(bundle, name))}
					>
						<FlowsheetMenu
							bundle={state.bundle}
							current={flowsheetIndex}
							onOpen={openFlowsheet}
							onDelete={deleteFlowsheetAt}
							onNew={() => setSettingUpFlowsheet(true)}
							switchOnly={phone}
						/>
					</BundleTitle>
				)}
				<span className="flex-1" />
				{state.status === "open" && (
					<CopyLink iconOnly={phone} graphArea={graphArea} />
				)}
				{!phone && (
					<button
						type="button"
						onClick={() => showRecentBundles(true)}
						className={headerButtonClass}
					>
						{t("app.recent")}
					</button>
				)}
			</header>
			<main className="flex min-h-0 flex-1 flex-col">
				{state.status === "undecodable" && (
					<div className="overflow-y-auto p-4 sm:p-8">
						<div
							role="alert"
							className={`${columnClass} space-y-2 rounded-xl border border-danger-line bg-danger-soft p-4`}
						>
							<p>{t("url.undecodable")}</p>
							{/* A phone only reads, so it starts no Bundle. */}
							{!phone && (
								<button
									type="button"
									onClick={() => setSettingUpBundle(true)}
									className="text-accent-ink underline"
								>
									{t("url.startNew")}
								</button>
							)}
						</div>
					</div>
				)}
				{state.status === "open" && (
					<Workspace
						bundle={state.bundle}
						edit={edit}
						at={flowsheetIndex}
						timesOpened={opened.times}
						phone={phone}
						graphAreaRef={setGraphArea}
					/>
				)}
			</main>
			{recentOpen && !settingUpBundle && !phone && (
				<RecentBundles
					recent={recent}
					onOpen={openBundle}
					onNew={() => setSettingUpBundle(true)}
					onClose={() => showRecentBundles(false)}
				/>
			)}
			{/* Cancel returns to where it was opened: Recent Bundles, or the link. */}
			{settingUpBundle && !phone && (
				<NewFlowsheetPopup
					title={t("recent.newBundle")}
					withPresets
					placeholder={t("app.untitledBundle")}
					onCreate={createBundle}
					onClose={() => setSettingUpBundle(false)}
				/>
			)}
			{/* Under Recent Bundles, it shows once they close. */}
			{state.status === "open" &&
				settingUpFlowsheet &&
				!recentOpen &&
				!phone && (
					<NewFlowsheetPopup
						title={t("flowsheets.add")}
						items={state.bundle.items}
						placeholder={numberedName(state.bundle.flowsheets.length)}
						onCreate={({ setup, newItems }) => {
							edit((bundle) => addFlowsheet(bundle, setup, newItems));
							openFlowsheet(state.bundle.flowsheets.length);
							setSettingUpFlowsheet(false);
						}}
						onClose={() => setSettingUpFlowsheet(false)}
					/>
				)}
		</div>
	);
}
