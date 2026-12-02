import {
	Handle,
	type HandleType,
	type Node,
	type NodeProps,
	NodeToolbar,
	Position,
} from "@xyflow/react";
import { type CSSProperties, createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle, Flowsheet, ItemId } from "../bundle";
import { formatAmount } from "../format";
import type { Fraction } from "../fraction";
import { BullseyeGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { machineIcon } from "../icon";
import { useItemText } from "../useItemText";
import { type GraphNode, gatherPort, pillPorts, type Row } from "./graph";
import {
	cardHeaderHeight,
	cardPadding,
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

/** How much shows of what isn't of the highlighted Item. */
const faded = 0.25;

/** How much shows of a card with a row of the highlighted Item. */
const fadedUsing = 0.35;

/** How much shows of a box of `item`, or a line, while `hovered` is highlighted. */
export function shownFor(hovered: ItemId | null, item: ItemId): number {
	return hovered === null || hovered === item ? 1 : faded;
}

/** The node of the graph of one kind. */
type NodeOf<Kind extends GraphNode["kind"]> = Extract<
	GraphNode,
	{ kind: Kind }
>;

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
	}
}

/**
 * A Process: its Machine and Runs, then a row for each Ingredient on the
 * left and each Output on the right, each with what the Process draws or
 * makes in all. Each row has a port in its Item's color on the card's edge.
 */
function ProcessCard({ node, bundle, flowsheet }: BoxProps<"process">) {
	const { t } = useTranslation();
	const { item: hovered } = useContext(HoverContext);
	const { iconOf } = useItemText(bundle.items);
	const { runsText } = useResultText(bundle, flowsheet);
	const { index, machine, runs, ingredients, outputs } = node;
	const opacity =
		hovered === null
			? 1
			: [...ingredients, ...outputs].some(({ item }) => item === hovered)
				? fadedUsing
				: faded;
	const runsShort =
		flowsheet.mode === "rate"
			? t("graph.runsPer", {
					runs: formatAmount(runs),
					unit: t(`graph.unit.${flowsheet.rateUnit}`),
				})
			: t("graph.runs", { runs: formatAmount(runs) });

	const port = (row: Row, index: number, type: HandleType) => {
		const highlighted = row.item === hovered;
		return (
			<PortDot
				key={row.port}
				id={row.port}
				type={type}
				y={rowPortY(index)}
				color={
					row.invalid ? "var(--color-danger-line)" : iconOf(row.item).color
				}
				highlighted={highlighted}
				opacity={highlighted ? 1 : opacity}
			/>
		);
	};

	return (
		<>
			<div
				className="min-w-[200px] rounded-xl border border-line bg-surface shadow-card transition-opacity"
				style={{ opacity }}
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
					<span
						className="rounded-full bg-runs-soft px-2 py-0.5 text-xs font-bold whitespace-nowrap text-runs"
						title={runsText(index, runs)}
					>
						{runsShort}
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
	const { nameOf, nameAndIdOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const name = nameOf(row.item);
	return (
		<div
			className={`flex items-center gap-[5px] text-xs whitespace-nowrap ${
				side === "out" ? "flex-row-reverse" : ""
			} ${row.invalid ? "text-danger" : "text-ink-soft"}`}
			style={{ height: rowHeight }}
			title={
				row.invalid
					? t("graph.noLongerInRecipe", { item: name })
					: nameAndIdOf(row.item)
			}
		>
			<IconTile icon={iconOf(row.item)} size={16} />
			<span className="flex gap-1">
				{!row.invalid && (
					<span className="font-bold">
						{quantityText(row.item, row.amount)}
					</span>
				)}
				<span>{name}</span>
			</span>
		</div>
	);
}

/** A port on a card's edge: a dot in its Item's color, ringed in white, bigger while its Item is highlighted. */
function PortDot({
	id,
	type,
	y,
	color,
	highlighted,
	opacity,
}: {
	id: string;
	type: HandleType;
	y: number;
	color: string;
	highlighted: boolean;
	opacity: number;
}) {
	const left = type === "target";
	return (
		<Handle
			id={id}
			type={type}
			position={left ? Position.Left : Position.Right}
			isConnectable={false}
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
	);
}

/** Where lines attach to a pill or a tag, which shows no dot there. */
function HiddenPort({
	id,
	type,
	y,
}: {
	id: string;
	type: HandleType;
	y: number;
}) {
	return (
		<Handle
			id={id}
			type={type}
			position={type === "target" ? Position.Left : Position.Right}
			isConnectable={false}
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
 * as a tag. While the pointer is on it, a tooltip breaks it down.
 */
function StreamPill({ node, bundle, flowsheet }: BoxProps<"stream">) {
	const { t } = useTranslation();
	const hover = useContext(HoverContext);
	const { nameOf, nameAndIdOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { item, wanted, putIn, leftover } = node;
	const icon = iconOf(item);
	const name = nameOf(item);
	const height = pillHeight(node);

	return (
		<div
			className="flex flex-col transition-opacity"
			style={{ opacity: shownFor(hover.item, item) }}
			title={nameAndIdOf(item)}
		>
			{wanted ? (
				<div
					className="flex items-center gap-1.5 rounded-full border-2 border-target-line bg-target-soft pr-2 pl-[5px] text-xs font-semibold whitespace-nowrap text-ink"
					style={{ height }}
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
				<span className="mt-1.5 ml-2.5 flex h-5 min-w-[76px] items-center justify-center self-start rounded-[10px] border border-dashed border-faint bg-canvas px-2 text-[10px] font-medium whitespace-nowrap text-muted">
					{t("graph.leftoverTag", { amount: quantityText(item, leftover) })}
				</span>
			)}
			<HiddenPort id={pillPorts.in} type="target" y={height / 2} />
			<HiddenPort id={pillPorts.out} type="source" y={height / 2} />
			<NodeToolbar
				isVisible={hover.pill === node.id}
				position={Position.Top}
				offset={8}
			>
				<StreamTip node={node} bundle={bundle} flowsheet={flowsheet} />
			</NodeToolbar>
		</div>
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

/** What the player gathers: a GATHER tag with its Item's icon and amount. */
function GatherTag({ node, bundle, flowsheet }: BoxProps<"gather">) {
	const { t } = useTranslation();
	const { item: hovered } = useContext(HoverContext);
	const { nameOf, nameAndIdOf, iconOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { item, amount } = node;
	return (
		<div
			className="flex items-center gap-1.5 rounded-[11px] border-[1.2px] border-gather-border bg-gather-soft pr-1.5 pl-[5px] transition-opacity"
			style={{
				minWidth: tagSize.width,
				height: tagSize.height,
				opacity: shownFor(hovered, item),
			}}
			title={nameAndIdOf(item)}
		>
			<IconTile icon={iconOf(item)} size={16} />
			<span className="text-[9.5px] font-bold tracking-[0.04em] text-gather-ink">
				{t("graph.gather")}
			</span>
			<span className="sr-only">{nameOf(item)}</span>
			<span className="ml-auto text-[11.5px] font-bold text-ink">
				{quantityText(item, amount)}
			</span>
			<HiddenPort id={gatherPort} type="source" y={tagSize.height / 2} />
		</div>
	);
}
