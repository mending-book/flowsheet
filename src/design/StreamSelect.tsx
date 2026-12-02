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
 * Named by a label for `id`. A Stream shows as its Item's name, as the
 * player doesn't see Stream numbers; only when the Item has several does each
 * show its number too, Stick 2, as a list can't show where each sits in the
 * graph.
 */
export function StreamSelect({
	id,
	item,
	items,
	streams,
	value,
	onChange,
	className,
}: {
	id: string;
	item: ItemId;
	items: Item[];
	streams: Stream[];
	value: StreamChoice;
	onChange: (choice: StreamChoice) => void;
	className: string;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(items);
	const ofItem = streamsOfItem(streams, item);
	const nameStream = (stream: Stream) =>
		ofItem.length > 1 ? streamName(stream) : nameOf(stream.item);

	return (
		<select
			id={id}
			value={String(value)}
			onChange={({ target }) =>
				onChange(target.value === "new" ? "new" : Number(target.value))
			}
			className={className}
		>
			{ofItem.map((stream) => (
				<option key={stream.stream} value={stream.stream}>
					{nameStream(stream)}
				</option>
			))}
			<option value="new">{t("design.newStream")}</option>
		</select>
	);
}
