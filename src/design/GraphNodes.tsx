import {
	Handle,
	type HandleType,
	type Node,
	type NodeProps,
	NodeToolbar,
	Position,
} from "@xyflow/react";
import {
	type CSSProperties,
	createContext,
	type ReactNode,
	useContext,
} from "react";
import { useTranslation } from "react-i18next";
import type { Bundle, Flowsheet, ItemId } from "../bundle";
import { formatAmount } from "../format";
import type { Fraction } from "../fraction";
import { BullseyeGlyph, RemoveGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { machineIcon } from "../icon";
import { useItemText } from "../useItemText";
import {
	type GraphNode,
	gatherPort,
	leftoverPort,
	type Port,
	pillPorts,
	type Row,
} from "./graph";
import {
	cardHeaderHeight,
	cardPadding,
	leftoverTagSize,
	pillHeight,
	rowHeight,
	rowPortY,
	tagSize,
} from "./layout";
import { useResultText } from "./ResultControls";

/** What a node's box is drawn from, besides the node itself. */
export type Drawn = { bundle: Bundle; flowsheet: Flowsheet };

/**
 * A node as React Flow draws it: the node of the graph, and what its box is
 * drawn from. After a change to the Flowsheet, React Flow can draw a node once
 * more with the data it had, such as a Process just removed, so a box takes
 * everything it shows from its own data.
 */
export type FlowNode = Node<{ node: GraphNode } & Drawn, "box">;

/**
 * What the pointer is on: the Item of the Stream or line under it, which the
 * graph highlights, and the pill whose breakdown shows.
 */
export interface Hover {
	item: ItemId | null;
	pill: string | null;
}

export const nothingHovered: Hover = { item: null, pill: null };

export const HoverContext = createContext<Hover>(nothingHovered);

/** A line being dragged: the port it comes from, and the port of each node that can take it, by the node's ID. */
export interface Drag {
	from: Port;
	takes: Map<string, string>;
}

/** The node of the graph of one kind. */
export type NodeOf<Kind extends GraphNode["kind"]> = Extract<
	GraphNode,
	{ kind: Kind }
>;

/** What the player is doing in the graph, as its nodes and lines show it. */
export interface Editing {
	/**
	 * Whether the player can edit the graph. When only reading it, its ports
	 * and handles connect nothing, and a GATHER tag isn't a button.
	 */
	editable: boolean;
	/** The ID of the node or line the player selected, if any. */
	selected: string | null;
	/** The line the player is dragging, if any. */
	drag: Drag | null;
	/** Removes what is selected, asking first where removing it asks. */
	removeSelected: () => void;
	/** Shows the Recipes that make what `tag` gathers, under the tag, which is at `anchor` on the screen. */
	openMake: (tag: NodeOf<"gather">, anchor: DOMRect) => void;
}

export const EditingContext = createContext<Editing>({
	editable: false,
	selected: null,
	drag: null,
	removeSelected: () => {},
	openMake: () => {},
});

/** How much shows of what isn't of the highlighted Item, or can't take the line being dragged. */
export const faded = 0.25;

/** How much shows of a card with a row of the highlighted Item. */
const fadedUsing = 0.35;

/** How much shows of a box of `item`, or a line, while `hovered` is highlighted. */
export function shownFor(hovered: ItemId | null, item: ItemId): number {
	return hovered === null || hovered === item ? 1 : faded;
}

/**
 * How much shows of the node `id`: `highlighted`, how much shows of it while
 * the pointer highlights an Item, except while a line is dragged, when only
 * where it comes from and what can take it show in full.
 */
function useShown(id: string, highlighted: number): number {
	const { drag } = useContext(EditingContext);
	if (!drag) return highlighted;
	return drag.from.node === id || drag.takes.has(id) ? 1 : faded;
}

/** The look of a selected card or pill: a blue outline just outside it. */
function selectedStyle(selected: boolean): CSSProperties {
	return selected
		? { outline: "2px solid var(--color-accent)", outlineOffset: 4 }
		: {};
}

type BoxProps<Kind extends GraphNode["kind"]> = { node: NodeOf<Kind> } & Drawn;

/** A node of the graph, drawn as its kind is. */
export function NodeBox({ data: { node, ...drawn } }: NodeProps<FlowNode>) {
	switch (node.kind) {
		case "process":
			return <ProcessCard node={node} {...drawn} />;
		case "stream":
			return <StreamPill node={node} {...drawn} />;
		case "gather":
			return <GatherTag node={node} {...drawn} />;
		case "leftover":
			return <LeftoverTag node={node} {...drawn} />;
	}
}

/**
 * A Process: its Machine and Runs, then a row for each Ingredient on the
 * left and each Output on the right, each with what the Process draws or
 * makes in all. Each row has a port in its Item's color on the card's edge,
 * which a line can be dragged from. Selected, it has a × that removes it.
 */
function ProcessCard({ node, bundle, flowsheet }: BoxProps<"process">) {
	const { t } = useTranslation();
	const { item: hovered } = useContext(HoverContext);
	const { editable, selected, drag, removeSelected } =
		useContext(EditingContext);
	const { iconOf } = useItemText(bundle.items);
	const { runsText, processName } = useResultText(bundle, flowsheet);
	const { id, index, machine, runs, ingredients, outputs } = node;
	const opacity = useShown(
		id,
		hovered === null
			? 1
			: [...ingredients, ...outputs].some(({ item }) => item === hovered)
				? fadedUsing
				: faded,
	);
	const isSelected = selected === id;
	const dropPort = drag?.takes.get(id);
	const runsShort =
		flowsheet.mode === "rate"
			? t("graph.runsPer", {
					runs: formatAmount(runs),
					unit: t(`graph.unit.${flowsheet.rateUnit}`),
				})
			: t("graph.runs", { runs: formatAmount(runs) });

	const port = (row: Row, index: number, type: HandleType) => {
		const highlighted = row.item === hovered && !drag;
		const y = rowPortY(index);
		return (
			<PortDot
				key={row.port}
				id={row.port}
				type={type}
				y={y}
				color={
					row.invalid ? "var(--color-danger-line)" : iconOf(row.item).color
				}
				connectable={editable && !row.invalid}
				highlighted={highlighted}
				opacity={highlighted ? 1 : opacity}
			>
				{dropPort === row.port && <DropRing y={y} />}
			</PortDot>
		);
	};

	return (
		<>
			<div
				className="min-w-[200px] rounded-xl border border-line bg-surface shadow-card transition-opacity"
				style={{ opacity, ...selectedStyle(isSelected) }}
			>
				<div
					className="flex items-center gap-2 border-b border-line pr-3 pl-2.5"
					// Less the card's top border.
					style={{ height: cardHeaderHeight - 1 }}
				>
					<IconTile icon={machineIcon(machine)} size={22} />
					<span className="flex-1 truncate text-[13px] font-semibold">
						{machine}
					</span>
					<span className="rounded-full bg-runs-soft px-2 py-0.5 text-xs font-bold whitespace-nowrap text-runs">
						<span aria-hidden="true">{runsShort}</span>
						{/* In words, and whether they are fixed, for screen readers. */}
						<span className="sr-only">{runsText(index, runs)}</span>
					</span>
				</div>
				{/* Rows are all as tall, so each Ingredient sits level with an Output. */}
				<div
					className="flex justify-between gap-6 px-3"
					style={{ paddingBlock: cardPadding }}
				>
					<div className="flex flex-col">
						{ingredients.map((row) => (
							<RowText
								key={row.port}
								row={row}
								side="in"
								bundle={bundle}
								flowsheet={flowsheet}
							/>
						))}
					</div>
					<div className="flex flex-col items-end">
						{outputs.map((row) => (
							<RowText
								key={row.port}
								row={row}
								side="out"
								bundle={bundle}
								flowsheet={flowsheet}
							/>
						))}
					</div>
				</div>
			</div>
			{ingredients.map((row, i) => port(row, i, "target"))}
			{outputs.map((row, i) => port(row, i, "source"))}
			{isSelected && (
				<RemoveMark
					label={t("graph.removeProcessOf", { process: processName(index) })}
					onRemove={removeSelected}
				/>
			)}
		</>
	);
}

/**
 * A row's Item and how much of it, such as "**2** Oak Log": an Ingredient's
 * at the left, an Output's at the right with its icon after it. A row only an
 * invalid connection has shows its Item in red, without an amount.
 */
function RowText({
	row,
	side,
	bundle,
	flowsheet,
}: { row: Row; side: "in" | "out" } & Drawn) {
	const { t } = useTranslation();
	const { nameOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const name = nameOf(row.item);
	return (
		<div
			className={`flex items-center gap-[5px] text-xs whitespace-nowrap ${
				side === "out" ? "flex-row-reverse" : ""
			} ${row.invalid ? "text-danger" : "text-ink-soft"}`}
			style={{ height: rowHeight }}
		>
			<IconTile icon={iconOf(row.item)} size={16} />
			<span className="flex gap-1">
				{!row.invalid && (
					<span className="font-bold">
						{quantityText(row.item, row.amount)}
					</span>
				)}
				<span>{name}</span>
				{/* Why it is red, for screen readers. */}
				{row.invalid && (
					<span className="sr-only">
						{t("graph.noLongerInRecipe", { item: name })}
					</span>
				)}
			</span>
		</div>
	);
}

/**
 * A port on a card's edge: a dot in its Item's color, ringed in white, bigger
 * while its Item is highlighted. A line can be dragged from it, and dropped
 * on it, unless it carries nothing. What follows it, such as a ring for a
 * line it can take, is drawn over it.
 */
function PortDot({
	id,
	type,
	y,
	color,
	connectable,
	highlighted,
	opacity,
	children,
}: {
	id: string;
	type: HandleType;
	y: number;
	color: string;
	connectable: boolean;
	highlighted: boolean;
	opacity: number;
	children?: ReactNode;
}) {
	const left = type === "target";
	return (
		<>
			<Handle
				id={id}
				type={type}
				position={left ? Position.Left : Position.Right}
				isConnectable={connectable}
				style={{
					top: y,
					width: 12,
					height: 12,
					minWidth: 0,
					minHeight: 0,
					background: color,
					border: "2px solid var(--color-surface)",
					opacity,
					transform: `translate(${left ? "-50%" : "50%"}, -50%) scale(${highlighted ? 1.3 : 1})`,
					transition: "transform 150ms, opacity 150ms",
				}}
			/>
			{children}
		</>
	);
}

/**
 * The ring around a port that can take the line being dragged, on the left
 * edge of its node, where lines come in.
 */
function DropRing({ y }: { y: number }) {
	return (
		<span
			aria-hidden="true"
			className="pointer-events-none absolute size-[22px] rounded-full border-[2.5px] border-drop"
			style={{
				top: y,
				left: 0,
				transform: "translate(-50%, -50%)",
				backgroundColor:
					"color-mix(in srgb, var(--color-drop) 15%, transparent)",
			}}
		/>
	);
}

/** A red × that removes what is selected, at the top right of its box unless `style` places it elsewhere. */
export function RemoveMark({
	label,
	onRemove,
	style,
}: {
	label: string;
	onRemove: () => void;
	style?: CSSProperties;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			onClick={(event) => {
				event.stopPropagation();
				onRemove();
			}}
			className="nodrag nopan absolute z-10 flex size-[22px] items-center justify-center rounded-full bg-danger-line text-on-accent shadow-card hover:bg-danger-hover"
			style={style ?? { top: -2, right: -2, transform: "translate(50%, -50%)" }}
		>
			<RemoveGlyph />
		</button>
	);
}

/** Where lines attach to a pill or a tag, which shows no dot there. */
function HiddenPort({
	id,
	type,
	y,
	connectable,
}: {
	id: string;
	type: HandleType;
	y: number;
	/** Whether a dragged line can be dropped on it. */
	connectable: boolean;
}) {
	return (
		<Handle
			id={id}
			type={type}
			position={type === "target" ? Position.Left : Position.Right}
			isConnectable={connectable}
			isConnectableStart={false}
			style={hiddenPortStyle(y)}
		/>
	);
}

function hiddenPortStyle(y: number): CSSProperties {
	return {
		top: y,
		width: 1,
		height: 1,
		minWidth: 0,
		minHeight: 0,
		border: 0,
		opacity: 0,
		pointerEvents: "none",
	};
}

/**
 * A Stream, as a pill in its Item's color with the amount put into it; a
 * Target, as a green pill with the amount wanted. A Leftover hangs under it
 * as a tag. While the pointer is on it, a tooltip breaks it down, and a
 * handle on its right lets the player drag a line from it to an Ingredient.
 * A selected Target has a × that removes it.
 */
function StreamPill({ node, bundle, flowsheet }: BoxProps<"stream">) {
	const { t } = useTranslation();
	const hover = useContext(HoverContext);
	const { editable, selected, drag, removeSelected } =
		useContext(EditingContext);
	const { nameOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { id, item, wanted, putIn, leftover } = node;
	const icon = iconOf(item);
	const name = nameOf(item);
	const height = pillHeight(node);
	const isSelected = wanted !== null && selected === id;
	const dropPort = drag?.takes.get(id);
	const opacity = useShown(id, shownFor(hover.item, item));

	return (
		<div className="group flex flex-col transition-opacity" style={{ opacity }}>
			{wanted ? (
				<div
					className="flex items-center gap-1.5 rounded-full border-2 border-target-line bg-target-soft pr-2 pl-[5px] text-xs font-semibold whitespace-nowrap text-ink"
					style={{ height, ...selectedStyle(isSelected) }}
				>
					<IconTile icon={icon} size={18} />
					<span>{name}</span>
					<span className="font-bold text-ok">
						{quantityText(item, wanted)}
					</span>
					<span className="ml-auto pl-2 text-target-line">
						<BullseyeGlyph />
					</span>
				</div>
			) : (
				<div
					className="flex items-center gap-1.5 rounded-full border-[1.5px] bg-surface pr-3 pl-1 text-[11.5px] font-semibold whitespace-nowrap text-ink"
					style={{ height, borderColor: icon.color }}
				>
					<IconTile icon={icon} size={18} />
					<span>{name}</span>
					<span className="font-medium text-muted">
						{quantityText(item, putIn)}
					</span>
				</div>
			)}
			{!leftover.isZero() && (
				<LeftoverText
					item={item}
					amount={leftover}
					bundle={bundle}
					flowsheet={flowsheet}
					className="mt-1.5 ml-2.5 self-start"
				/>
			)}
			<HiddenPort
				id={pillPorts.in}
				type="target"
				y={height / 2}
				connectable={editable}
			/>
			{/* The Stream's lines start here, so it stays when nothing can be dragged from it. */}
			<Handle
				id={pillPorts.out}
				type="source"
				isConnectable={editable}
				isConnectableEnd={false}
				position={Position.Right}
				className={
					editable && !drag ? "opacity-0 group-hover:opacity-100" : "opacity-0"
				}
				style={{
					top: height / 2,
					width: 10,
					height: 10,
					minWidth: 0,
					minHeight: 0,
					background: "var(--color-surface)",
					border: "2px solid var(--color-accent)",
					transition: "opacity 150ms",
				}}
			/>
			{dropPort === pillPorts.in && <DropRing y={height / 2} />}
			{isSelected && (
				<RemoveMark
					label={t("graph.removeTargetOf", { item: name })}
					onRemove={removeSelected}
				/>
			)}
			<NodeToolbar
				isVisible={hover.pill === id && !drag}
				position={Position.Top}
				offset={8}
			>
				<StreamTip node={node} bundle={bundle} flowsheet={flowsheet} />
			</NodeToolbar>
		</div>
	);
}

/**
 * "+N left over" in a dashed tag, N being how much of `item` is left over:
 * under a Stream's pill, or beside an Output that goes into no Stream.
 */
function LeftoverText({
	item,
	amount,
	bundle,
	flowsheet,
	className = "",
}: {
	item: ItemId;
	amount: Fraction;
	className?: string;
} & Drawn) {
	const { t } = useTranslation();
	const { quantityText } = useResultText(bundle, flowsheet);
	return (
		<span
			className={`flex items-center justify-center rounded-[10px] border border-dashed border-faint bg-canvas px-2 text-[10px] font-medium whitespace-nowrap text-muted ${className}`}
			style={{
				minWidth: leftoverTagSize.width,
				height: leftoverTagSize.height,
			}}
		>
			{t("graph.leftoverTag", { amount: quantityText(item, amount) })}
		</span>
	);
}

/**
 * What a Stream carries: how much is made and gathered into it, how much
 * each Process draws from it and the Targets want, and what is left over.
 */
function StreamTip({ node, bundle, flowsheet }: BoxProps<"stream">) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(bundle.items);
	const { per, quantityText } = useResultText(bundle, flowsheet);
	const { item, made, putIn, leftover, wanted, draws } = node;
	const gathered = putIn.minus(made);
	const amount = (key: "made" | "gathered", value: Fraction) => {
		const text = quantityText(item, value);
		return per
			? t(`graph.${key}Per`, { amount: text, per })
			: t(`graph.${key}`, { amount: text });
	};
	const amounts = [
		...(made.isPositive() || !gathered.isPositive()
			? [amount("made", made)]
			: []),
		...(gathered.isPositive() ? [amount("gathered", gathered)] : []),
	].join(", ");
	const taken = [
		...draws.map((draw) =>
			t("graph.drawn", {
				amount: quantityText(item, draw.amount),
				process: draw.makes.map(nameOf).join(" + "),
			}),
		),
		...(wanted
			? [t("graph.wanted", { amount: quantityText(item, wanted) })]
			: []),
	].join(", ");

	return (
		<div
			role="tooltip"
			className="max-w-xs rounded-[10px] bg-ink px-3 py-2 text-xs leading-5 text-on-accent shadow-popup"
		>
			<p className="font-semibold">
				{t("graph.breakdown", { item: nameOf(item), amounts })}
			</p>
			{taken && <p>{taken}</p>}
			{!leftover.isZero() && (
				<p className="text-faint">
					{t("graph.leftoverTip", { amount: quantityText(item, leftover) })}
				</p>
			)}
		</div>
	);
}

/**
 * What the player gathers: a GATHER tag with its Item's icon and amount.
 * Clicking it shows the Recipes that make its Item, unless the graph is only
 * read, where it is just a tag.
 */
function GatherTag({ node, bundle, flowsheet }: BoxProps<"gather">) {
	const { t } = useTranslation();
	const { item: hovered } = useContext(HoverContext);
	const { editable, drag, openMake } = useContext(EditingContext);
	const { nameOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { id, item, amount } = node;
	const name = nameOf(item);
	const opacity = useShown(id, shownFor(hovered, item));
	const look =
		"flex items-center gap-1.5 rounded-[11px] border-[1.2px] border-gather-border bg-gather-soft pr-1.5 pl-[5px]";
	const size = { minWidth: tagSize.width, height: tagSize.height };
	const content = (
		<>
			<IconTile icon={iconOf(item)} size={16} />
			<span className="text-[9.5px] font-bold tracking-[0.04em] text-gather-ink">
				{t("graph.gather")}
			</span>
			<span className="sr-only">{name}</span>
			<span className="ml-auto text-[11.5px] font-bold text-ink">
				{quantityText(item, amount)}
			</span>
		</>
	);
	return (
		<div className="transition-opacity" style={{ opacity }}>
			{editable ? (
				<button
					type="button"
					onClick={(event) => {
						event.stopPropagation();
						openMake(node, event.currentTarget.getBoundingClientRect());
					}}
					disabled={!!drag}
					aria-haspopup="dialog"
					className={`${look} hover:border-gather-line`}
					style={size}
				>
					{content}
				</button>
			) : (
				<div className={look} style={size}>
					{content}
				</div>
			)}
			<HiddenPort
				id={gatherPort}
				type="source"
				y={tagSize.height / 2}
				connectable={false}
			/>
		</div>
	);
}

/**
 * What an Output that goes into no Stream leaves over, all it makes: a
 * Leftover tag beside the Output, as under a Stream's pill. It shows even
 * when that is nothing.
 */
function LeftoverTag({ node, bundle, flowsheet }: BoxProps<"leftover">) {
	const { item: hovered } = useContext(HoverContext);
	const { nameOf } = useItemText(bundle.items);
	const { id, item, amount } = node;
	const opacity = useShown(id, shownFor(hovered, item));
	return (
		<div className="flex transition-opacity" style={{ opacity }}>
			<LeftoverText
				item={item}
				amount={amount}
				bundle={bundle}
				flowsheet={flowsheet}
			/>
			<span className="sr-only">{nameOf(item)}</span>
			<HiddenPort
				id={leftoverPort}
				type="target"
				y={leftoverTagSize.height / 2}
				connectable={false}
			/>
		</div>
	);
}
