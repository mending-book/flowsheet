import { useTranslation } from "react-i18next";
import {
	type Item,
	type ItemId,
	newStream,
	type Stream,
	streamsOfItem,
} from "../bundle";
import { useItemText } from "../useItemText";

/**
 * Which Stream of an Item a use of it draws from or goes into: one of the
 * Item's Streams, by its number, or a new Stream.
 */
export type StreamChoice = number | "new";

/** The number of the Stream of `item` that `choice` picks, among `streams`. */
export function chosenStream(
	choice: StreamChoice,
	streams: Stream[],
	item: ItemId,
): number {
	return choice === "new" ? newStream(streams, item) : choice;
}

/**
 * Picks one of the Streams of `item` in `streams`, or a new Stream of it.
 * Named by a label for `id`, or else by `label`.
 */
export function StreamSelect({
	id,
	label,
	item,
	items,
	streams,
	value,
	onChange,
	streamLabel,
	className,
}: {
	id: string;
	label?: string;
	item: ItemId;
	items: Item[];
	streams: Stream[];
	value: StreamChoice;
	onChange: (choice: StreamChoice) => void;
	/** How each Stream reads: by default its Item's name and its number, Stick 2. */
	streamLabel?: (stream: Stream) => string;
	className: string;
}) {
	const { t } = useTranslation();
	const { streamName } = useItemText(items);
	const nameStream = streamLabel ?? streamName;

	return (
		<select
			id={id}
			aria-label={label}
			value={String(value)}
			onChange={({ target }) =>
				onChange(target.value === "new" ? "new" : Number(target.value))
			}
			className={className}
		>
			{streamsOfItem(streams, item).map((stream) => (
				<option key={stream.stream} value={stream.stream}>
					{nameStream(stream)}
				</option>
			))}
			<option value="new">{t("design.newStream")}</option>
		</select>
	);
}
