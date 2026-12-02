import { type FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	displayName,
	firstStream,
	type Item,
	type ItemId,
	type Mode,
	parseTargetAmount,
	type RateUnit,
	type Stream,
	searchItems,
	streamsOfItem,
	type Target,
} from "../bundle";
import {
	chosenStream,
	type StreamChoice,
	StreamSelect,
} from "../design/StreamSelect";
import { IconTile } from "../IconTile";
import { itemIcon } from "../icon";
import { Field } from "../items/Field";
import { Popup } from "../Popup";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
	textButtonClass,
} from "../styles";
import { useItemText } from "../useItemText";
import {
	amountInputMode,
	useAmountProblem,
	useShortRate,
} from "./targetAmount";

/**
 * Adds a Target: the player searches for its Item and picks it, then gives
 * the amount, 1 to start with. When the Item already has a Stream in the
 * Flowsheet, the Target becomes that Stream (ADR-0010), or a new one if the
 * player picks New Stream instead.
 */
export function AddTargetPopup({
	items,
	streams,
	mode,
	rateUnit,
	picked = null,
	onAdd,
	onClose,
}: {
	items: Item[];
	streams: Stream[];
	mode: Mode;
	rateUnit: RateUnit;
	/** The Item picked as the popup opens, such as one dropped on the Targets. */
	picked?: ItemId | null;
	onAdd: (target: Target) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName, unitOf } = useItemText(items);
	const { per } = useShortRate(rateUnit);
	const searchRef = useRef<HTMLInputElement>(null);
	const amountRef = useRef<HTMLInputElement>(null);
	const [item, setItem] = useState<ItemId | null>(picked);
	const [search, setSearch] = useState("");
	const [amount, setAmount] = useState("1");
	/** The Stream the player picked, or null for the Item's first Stream. */
	const [stream, setStream] = useState<StreamChoice | null>(null);
	const [showProblems, setShowProblems] = useState(false);
	const amountProblemText = useAmountProblem(mode);

	const found = searchItems(items, search);
	const itemProblem = showProblems && item === null;
	const amountProblem = showProblems && !parseTargetAmount(amount, mode);
	const itemStreams = item === null ? [] : streamsOfItem(streams, item);
	const choice = item === null ? null : (stream ?? firstStream(streams, item));

	// The popup gives the focus to its first button, ×. The player starts by
	// searching, or once an Item is picked, with its amount.
	useEffect(() => {
		if (item === null) searchRef.current?.focus();
		else {
			amountRef.current?.focus();
			amountRef.current?.select();
		}
	}, [item]);

	const pick = (id: ItemId | null) => {
		setItem(id);
		setStream(null);
		setSearch("");
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const parsed = parseTargetAmount(amount, mode);
		if (item === null || !parsed || choice === null) {
			setShowProblems(true);
			return;
		}
		onAdd({
			item,
			amount: parsed,
			stream: chosenStream(choice, streams, item),
		});
	};

	return (
		<Popup title={t("design.addTarget")} onClose={onClose}>
			<form onSubmit={submit} noValidate className="space-y-4">
				{item === null ? (
					<div>
						<input
							ref={searchRef}
							type="search"
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							onKeyDown={(event) => {
								const [first] = found;
								// Enter picks the first Item found, rather than adding nothing.
								if (event.key === "Enter" && search.trim() !== "" && first) {
									event.preventDefault();
									pick(first.id);
								}
							}}
							placeholder={t("summary.searchItems")}
							aria-label={t("summary.searchItems")}
							aria-invalid={itemProblem}
							autoCapitalize="none"
							autoCorrect="off"
							spellCheck={false}
							className={`${fieldClass(itemProblem)} w-full`}
						/>
						<ItemList items={items} found={found} onPick={(id) => pick(id)} />
						{itemProblem && (
							<p className={problemClass}>{t("design.needsItem")}</p>
						)}
					</div>
				) : (
					<>
						<PickedItem items={items} id={item} onChange={() => pick(null)} />
						<Field
							label={t("design.amount")}
							problem={amountProblem ? amountProblemText : null}
						>
							{(props) => (
								<div className="mt-1 flex items-center gap-2">
									<input
										{...props}
										ref={amountRef}
										type="text"
										inputMode={amountInputMode(mode)}
										value={amount}
										onChange={(event) => setAmount(event.target.value)}
										className={`${fieldClass(amountProblem)} w-24`}
									/>
									<span className="text-sm text-muted">
										{mode === "rate"
											? per(t(`units.${unitOf(item)}`))
											: t(`units.${unitOf(item)}`)}
									</span>
								</div>
							)}
						</Field>
						{choice !== null && itemStreams.length > 0 && (
							<Field label={t("design.stream")}>
								{({ id }) => (
									<StreamSelect
										id={id}
										item={item}
										items={items}
										streams={streams}
										value={choice}
										onChange={setStream}
										// The player doesn't see Stream numbers; only several Streams
										// of the Item need them, as a list can't show where each sits
										// in the graph.
										streamLabel={(stream) =>
											itemStreams.length > 1
												? streamName(stream)
												: nameOf(stream.item)
										}
										className={`${fieldClass()} mt-1 w-full`}
									/>
								)}
							</Field>
						)}
					</>
				)}
				<div className="flex justify-end gap-2">
					<button type="button" onClick={onClose} className={buttonClass}>
						{t("app.cancel")}
					</button>
					<button type="submit" className={primaryButtonClass}>
						{t("design.addTarget")}
					</button>
				</div>
			</form>
		</Popup>
	);
}

/** The Bundle's Items to pick a Target's from, as many as `found` has: icon, name, and ID. */
function ItemList({
	items,
	found,
	onPick,
}: {
	items: Item[];
	found: Item[];
	onPick: (id: ItemId) => void;
}) {
	const { t } = useTranslation();

	return (
		<div className="mt-2 h-[220px] overflow-y-auto rounded-lg border border-line p-1">
			{found.length === 0 ? (
				<p className="px-2 py-1 text-sm text-muted">
					{items.length === 0 ? t("summary.noItems") : t("items.noMatch")}
				</p>
			) : (
				<ul>
					{found.map((item) => {
						const shown = displayName(item);
						return (
							<li key={item.id}>
								<button
									type="button"
									onClick={() => onPick(item.id)}
									className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-1 text-left text-sm hover:bg-hover"
								>
									<span className="flex min-w-0 items-center gap-2">
										<IconTile icon={itemIcon(item)} />
										<span className="truncate">{shown}</span>
									</span>
									{shown !== item.id && (
										<span className="shrink-0 truncate font-mono text-xs text-muted">
											{item.id}
										</span>
									)}
								</button>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}

/** The Item `id` picked for the Target, on a light blue card, with Change to pick another. */
function PickedItem({
	items,
	id,
	onChange,
}: {
	items: Item[];
	id: ItemId;
	onChange: () => void;
}) {
	const { t } = useTranslation();
	const { iconOf, nameOf } = useItemText(items);
	const shown = nameOf(id);

	return (
		<div className="flex items-center gap-3 rounded-lg border border-accent-line bg-accent-soft p-3">
			<IconTile icon={iconOf(id)} size={32} />
			<div className="min-w-0 flex-1">
				<p className="truncate font-medium">{shown}</p>
				{shown !== id && (
					<p className="truncate font-mono text-xs text-muted">{id}</p>
				)}
			</div>
			<button
				type="button"
				onClick={onChange}
				aria-label={t("summary.changeItem")}
				className={textButtonClass}
			>
				{t("summary.change")}
			</button>
		</div>
	);
}
