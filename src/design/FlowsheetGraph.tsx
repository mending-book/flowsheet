import "@xyflow/react/dist/style.css";
import {
	Background,
	BackgroundVariant,
	type ConnectionLineComponentProps,
	type Edge,
	EdgeLabelRenderer,
	type EdgeProps,
	type FitViewOptions,
	getBezierPath,
	type IsValidConnection,
	type OnConnectEnd,
	type OnConnectStart,
	type OnNodesChange,
	Panel,
	ReactFlow,
	ReactFlowProvider,
	useReactFlow,
	useUpdateNodeInternals,
} from "@xyflow/react";
import {
	type ReactNode,
	useContext,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	disconnect,
	type Flowsheet,
	gatherIngredient,
	type InputPlace,
	type ItemId,
	type MakingPlace,
	newStream,
	outputItems,
	type ProcessIngredient,
	type ProcessOutput,
	removeTargetsOf,
	setOutputStream,
} from "../bundle";
import { FitGlyph, MinusGlyph, PlusGlyph } from "../glyphs";
import { Popup } from "../Popup";
import { RecipeEditor } from "../recipes/RecipeEditor";
import { graphFrameClass } from "../styles";
import { useItemText } from "../useItemText";
import { elkInWorker } from "./elk";
import {
	GraphMenu,
	MakeMenu,
	type MenuAnchor,
	NewStreamChoice,
} from "./GraphMenu";
import {
	type Drag,
	EditingContext,
	type FlowNode,
	faded,
	LightingContext,
	NodeBox,
	RemoveMark,
} from "./GraphNodes";
import {
	dropAt,
	type Graph,
	type GraphEdge,
	type GraphNode,
	type LetGo,
	nodeAfterEdit,
	type Port,
	type PortPlace,
	placeOf,
	portsTaking,
	whatMakes,
} from "./graph";
import {
	fitPadding,
	type GraphShape,
	type Layout,
	layOutGraph,
	type Point,
	type Size,
	shapeOf,
	targetsEndView,
} from "./layout";
import { ProcessPopup, StreamPopup } from "./NodePopup";
import { type ResultActions, recipeAt, useResultText } from "./ResultControls";

/**
 * A line as React Flow draws it: along the route the layout gave it, in its
 * Item's color. A GATHER tag's line is dashed amber, a Leftover tag's dashed
 * gray, and an invalid one dashed red. A removable one can be selected.
 */
type FlowEdge = Edge<
	{
		route: Point[];
		color: string;
		/** The kind of tag the line joins, if it joins one. */
		tag: "gather" | "leftover" | null;
		invalid: boolean;
		removable: boolean;
	},
	"line"
>;

export interface GraphProps {
	graph: Graph;
	bundle: Bundle;
	/** The Flowsheet the graph is of. */
	flowsheet: Flowsheet;
	/**
	 * What the player can do with it, or null where the player only reads it, as
	 * on a phone: it pans and zooms, but a tap selects, connects, and opens
	 * nothing.
	 */
	actions: ResultActions | null;
}

/**
 * A menu open over the graph. One makes an Item with a Recipe: where a GATHER
 * tag gathers it, or into the Stream whose pill's left dot was dropped on
 * empty space. The others say what to do with a line from an Ingredient or an
 * Output dropped there. Where an Ingredient is a Tag, `picked` is the Item of
 * it the player picked to make, once they did. A line dropped on empty space
 * stays drawn while the menu it opened is open.
 */
type Menu = {
	at: MenuAnchor;
	frame: Size;
	/** The line dropped, from its port to where it was dropped, in the frame, if one opened the menu. */
	line: { from: Point; to: Point } | null;
} & (
	| { kind: "make"; place: InputPlace; picked: ItemId | null }
	| { kind: "ingredient"; place: ProcessIngredient; picked: ItemId | null }
	| { kind: "output"; place: ProcessOutput }
);

const nodeTypes = { box: NodeBox };
const edgeTypes = { line: Line };

/** Small graphs aren't blown up past their real size. */
const fitViewOptions: FitViewOptions = { padding: fitPadding, maxZoom: 1 };

/** How round a line's bends are at most, in pixels. */
const bendRadius = 14;

/** How thick a line is while it lights up, a tag's too, in pixels. */
const highlightedWidth = 3.5;

/**
 * The Flowsheet drawn as a graph that flows from left to right: Process
 * cards, Stream pills in their Items' colors, green Targets, GATHER tags, and
 * Leftover tags beside the Outputs that go into no Stream. The layout is
 * automatic. The player pans by dragging empty space and zooms
 * with the wheel, a pinch, or the buttons in the corner; the graph opens
 * showing all of it, except read-only on a phone, where one too big to read
 * whole opens at 100% on the Targets' end. Pointing at a card, a Stream, or a
 * Target lights it up with what makes it, and everything else fades; clicking
 * or tapping one pins that until empty space, Escape, or a line is clicked.
 *
 * The player edits the Flowsheet in it: selects a card, a Target, or a line
 * and removes it; drags lines between ports and either end of a Stream's
 * pill; and fixes a Process's Runs or a Stream's amount in a popup opened by
 * double-clicking it. A GATHER tag, or a pill's left dot dropped on empty
 * space, offers the Recipes that make its Item there, or a new Recipe written
 * for it in a popup when none makes it; where it gathers a Tag with several
 * Items, the player first picks which of them to make. A read-only graph only
 * pans and zooms.
 */
export function FlowsheetGraph(props: GraphProps) {
	return (
		<ReactFlowProvider>
			<GraphView {...props} />
		</ReactFlowProvider>
	);
}

function GraphView({ graph, bundle, flowsheet, actions }: GraphProps) {
	const editable = actions !== null;
	const { t } = useTranslation();
	const { iconOf, nameOf } = useItemText(bundle.items, bundle.tags);
	const { processName } = useResultText(bundle, flowsheet);
	const { sizes, onNodesChange } = useMeasuredSizes();
	const { layout, fits } = useLayout(graph, sizes);
	/** The card or pill the pointer is on. */
	const [hovered, setHovered] = useState<string | null>(null);
	/** The card or pill the player pinned, in the Flowsheet as it was then. */
	const [pin, setPin] = useState<{ id: string; of: Flowsheet } | null>(null);
	const frame = useRef<HTMLDivElement>(null);
	/** What the player selected, while the Flowsheet stays as it was then. */
	const [selection, setSelection] = useState<{
		id: string;
		of: Flowsheet;
	} | null>(null);
	const [drag, setDrag] = useState<Drag | null>(null);
	/** Where the line being dragged comes from, for React Flow to ask about while it is dragged. */
	const dragFrom = useRef<Port | null>(null);
	const [menu, setMenu] = useState<Menu | null>(null);
	/** The ID of the node whose popup is open. */
	const [popup, setPopup] = useState<string | null>(null);
	/**
	 * Where the Item is made that the player is writing a new Recipe for, from
	 * a menu where no Recipe made it: a Stream, or an Ingredient.
	 */
	const [newRecipeFor, setNewRecipeFor] = useState<MakingPlace | null>(null);

	// Laid out anew with other nodes or lines, the graph is shown whole again,
	// or, read-only on a phone, at 100% on the Targets' end when all of it
	// wouldn't fit at 100%.
	const { fitView, setViewport, flowToScreenPosition } = useReactFlow();
	const openView = useEffectEvent(() => {
		const box = frame.current;
		const view =
			editable || !layout || !box
				? null
				: targetsEndView(graph, layout, sizes, {
						width: box.clientWidth,
						height: box.clientHeight,
					});
		void (view ? setViewport(view) : fitView(fitViewOptions));
	});
	useEffect(() => {
		if (fits > 0) openView();
	}, [fits]);

	const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
	const edgeById = new Map(graph.edges.map((edge) => [edge.id, edge]));

	// The pin follows its node through the player's edits, and goes with it.
	if (pin && pin.of !== flowsheet) {
		const id = nodeAfterEdit(pin.id, pin.of, flowsheet);
		setPin(id !== null && nodeById.has(id) ? { id, of: flowsheet } : null);
	}
	const pinned = pin?.of === flowsheet ? pin.id : null;
	const pinNode = (id: string | null) =>
		setPin(id === null ? null : { id, of: flowsheet });
	/** Lets go of what is selected and what is pinned. */
	const letGo = () => {
		select(null);
		pinNode(null);
	};
	/**
	 * The node that lights up with what makes it: the pinned one, or with none
	 * pinned, the one pointed at. None does while a line is dragged, which
	 * fades the graph its own way.
	 */
	const lightsFrom = drag ? null : (pinned ?? hovered);
	const highlight =
		lightsFrom !== null && nodeById.has(lightsFrom)
			? whatMakes(graph, lightsFrom)
			: null;

	/**
	 * What a line is called for a screen reader: its Item, and the Process it
	 * comes out of or goes into, or that it is gathered. A line's other end is
	 * a Stream of that Item, which it doesn't name, as the player never sees a
	 * Stream's number.
	 */
	const lineName = (edge: GraphEdge) => {
		const source = nodeById.get(edge.from.node);
		const target = nodeById.get(edge.to.node);
		const named = { item: nameOf(edge) };
		if (source?.kind === "process") {
			return t("graph.lineFrom", {
				...named,
				process: processName(source.index),
			});
		}
		if (target?.kind === "process") {
			return t(
				source?.kind === "gather" ? "graph.lineGatheredFor" : "graph.lineInto",
				{ ...named, process: processName(target.index) },
			);
		}
		return t("graph.lineGathered", named);
	};
	const selected =
		selection?.of === flowsheet &&
		(nodeById.has(selection.id) || edgeById.has(selection.id))
			? selection.id
			: null;
	const select = (id: string | null) =>
		setSelection(id === null ? null : { id, of: flowsheet });

	/** Removes what is selected, a Process, a Target, or a line, at once, with every Process that then leads to no Target. */
	const removeSelected = () => {
		if (selected === null || !actions) return;
		const node = nodeById.get(selected);
		const connection = edgeById.get(selected)?.connection;
		if (node?.kind === "process") {
			actions.remove(node.index);
		} else if (node?.kind === "stream") {
			const stream = { item: node.item, stream: node.stream };
			actions.reconnect((flowsheet) => removeTargetsOf(flowsheet, stream));
		} else if (connection) {
			const { way, ...line } = connection;
			actions.reconnect((flowsheet) => disconnect(flowsheet, way, line));
		} else {
			return;
		}
		letGo();
		// What the pointer was on may be gone, and wouldn't say it left.
		setHovered(null);
	};

	// Delete or Backspace removes what is selected, and Escape lets it and the
	// pin go, unless the player is typing or a popup is open.
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (isMeantElsewhere(event.target)) return;
		if (
			selected !== null &&
			(event.key === "Delete" || event.key === "Backspace")
		) {
			event.preventDefault();
			removeSelected();
		} else if (
			(selected !== null || pinned !== null) &&
			event.key === "Escape"
		) {
			letGo();
		}
	});
	useEffect(() => {
		const listen = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("keydown", listen);
		return () => window.removeEventListener("keydown", listen);
	}, []);

	/** Where the graph's frame is on the screen, and how big. */
	const frameRect = () => frame.current?.getBoundingClientRect() ?? null;
	const frameSize = (rect: DOMRect): Size => ({
		width: rect.width,
		height: rect.height,
	});

	const openMake = (input: InputPlace, anchor: DOMRect) => {
		const rect = frameRect();
		if (!rect) return;
		select(null);
		setMenu({
			kind: "make",
			place: input,
			picked: null,
			at: {
				x: anchor.left - rect.left,
				top: anchor.top - rect.top,
				bottom: anchor.bottom - rect.top,
			},
			frame: frameSize(rect),
			line: null,
		});
	};

	const onConnectStart: OnConnectStart = (_, { nodeId, handleId }) => {
		if (nodeId === null || handleId === null) return;
		const from = { node: nodeId, port: handleId };
		dragFrom.current = from;
		setMenu(null);
		select(null);
		setHovered(null);
		setDrag({
			from,
			takes: new Map(
				graph.nodes.flatMap((node) => {
					const ports = portsTaking(graph, from, node.id);
					return ports.length > 0 ? [[node.id, ports] as const] : [];
				}),
			),
		});
	};

	// A line dropped on what can take it connects, anywhere on a pill or a
	// card, but on the card it starts from only at a dot that takes it.
	// Dropped on empty space from an Ingredient, an Output, or the left of a
	// pill, it opens what to do with it instead. Anywhere else it goes.
	const onConnectEnd: OnConnectEnd = (event, state) => {
		const from = dragFrom.current;
		dragFrom.current = null;
		setDrag(null);
		const point = "changedTouches" in event ? event.changedTouches[0] : event;
		if (!from || !point) return;
		const under = document.elementFromPoint(point.clientX, point.clientY);
		const node = under?.closest(".react-flow__node")?.getAttribute("data-id");
		const at: LetGo | null =
			state.isValid && state.toHandle
				? { node: state.toHandle.nodeId, port: state.toHandle.id ?? null }
				: node
					? { node, port: null }
					: null;
		const drop = at ? dropAt(graph, from, at) : null;
		if (drop) {
			actions?.reconnect(drop.change);
			return;
		}
		const place = placeOf(graph, from);
		const rect = frameRect();
		if (
			!rect ||
			!isEmptySpace(under) ||
			!state.from ||
			!place ||
			(place.kind === "stream" && place.side !== "in")
		) {
			return;
		}
		const start = flowToScreenPosition(state.from);
		const to = { x: point.clientX - rect.left, y: point.clientY - rect.top };
		setMenu({
			...menuFor(place),
			at: { x: to.x, top: to.y, bottom: to.y },
			frame: frameSize(rect),
			line: { from: { x: start.x - rect.left, y: start.y - rect.top }, to },
		});
	};

	// Snaps the line being dragged only to a port that can take it.
	const isValidConnection: IsValidConnection<FlowEdge> = (connection) => {
		const from = dragFrom.current;
		if (!from) return false;
		const fromSource =
			connection.source === from.node && connection.sourceHandle === from.port;
		const [node, port] = fromSource
			? [connection.target, connection.targetHandle]
			: [connection.source, connection.sourceHandle];
		return !!port && portsTaking(graph, from, node).includes(port);
	};

	// A Process card keeps its node when its rows change, as when its Recipe or
	// an Item's ID is edited while the graph shows, so React Flow is told to
	// find its ports anew; until then, lines to its new ports can't be drawn.
	const updateNodeInternals = useUpdateNodeInternals();
	const cardPorts = JSON.stringify(
		graph.nodes.flatMap((node) =>
			node.kind === "process"
				? [
						[
							node.id,
							...[...node.ingredients, ...node.outputs].map((row) => row.port),
						],
					]
				: [],
		),
	);
	useEffect(() => {
		const cards: string[][] = JSON.parse(cardPorts);
		updateNodeInternals(cards.map(([id]) => id ?? ""));
	}, [cardPorts, updateNodeInternals]);

	/** The kind of each tag, by its ID. */
	const tags = new Map(
		graph.nodes.flatMap((node) =>
			node.kind === "gather" || node.kind === "leftover"
				? [[node.id, node.kind] as const]
				: [],
		),
	);
	const nodes = graph.nodes.map((node): FlowNode => {
		// A node the layout hasn't placed yet is drawn hidden, so it can be
		// measured for the layout.
		const point = layout?.nodes.get(node.id);
		const measured = sizes.get(node.id);
		return {
			id: node.id,
			type: "box",
			data: { node, bundle, flowsheet },
			position: point ?? { x: 0, y: 0 },
			...(measured && { measured }),
			...(!point && { style: { visibility: "hidden" } }),
			domAttributes: { "aria-roledescription": t(roleOf(node)) },
		};
	});
	const edges = graph.edges.map((edge): FlowEdge => {
		const { id, from, to, invalid, connection } = edge;
		const route = layout?.edges.get(id) ?? [];
		return {
			id,
			type: "line",
			source: from.node,
			sourceHandle: from.port,
			target: to.node,
			targetHandle: to.port,
			// In place of React Flow's own, which reads out the nodes' IDs.
			ariaLabel: lineName(edge),
			data: {
				route,
				color: iconOf(edge).color,
				tag: tags.get(from.node) ?? tags.get(to.node) ?? null,
				invalid,
				removable: editable && connection !== null,
			},
			hidden: route.length < 2,
		};
	});

	const closeMenu = () => setMenu(null);
	/** Closes the menu and opens the Recipe editor for a new Recipe that makes the Item at `place`. */
	const startNewRecipe = (place: MakingPlace) => {
		closeMenu();
		setNewRecipeFor(place);
	};
	const popupNode = popup === null ? undefined : nodeById.get(popup);
	const closePopup = () => setPopup(null);
	const closeNewRecipe = () => setNewRecipeFor(null);
	/**
	 * The Recipe of the Process a line was dragged from onto empty space, which
	 * names the menu it opened, unless that makes a Tag.
	 */
	const draggedFrom =
		menu?.kind === "ingredient" || menu?.kind === "output"
			? flowsheet.processes[menu.place.process]
			: undefined;
	const draggedRecipe = draggedFrom && recipeAt(bundle, draggedFrom.recipe);

	return (
		<EditingContext
			value={{
				editable,
				selected,
				drag,
				removeSelected,
				openMake,
			}}
		>
			<LightingContext
				// While a node is pinned, pointing at another changes nothing.
				value={{
					highlight,
					hovered: pinned === null ? hovered : null,
					pinned,
				}}
			>
				<div ref={frame} className={`relative ${graphFrameClass}`}>
					<ReactFlow
						nodes={nodes}
						edges={edges}
						nodeTypes={nodeTypes}
						edgeTypes={edgeTypes}
						onNodesChange={onNodesChange}
						nodesDraggable={false}
						nodesConnectable={editable}
						nodesFocusable={false}
						edgesFocusable={false}
						elementsSelectable={false}
						connectOnClick={false}
						zoomOnDoubleClick={false}
						proOptions={{ hideAttribution: true }}
						connectionLineComponent={DragLine}
						isValidConnection={isValidConnection}
						onConnectStart={onConnectStart}
						onConnectEnd={onConnectEnd}
						deleteKeyCode={null}
						selectionKeyCode={null}
						multiSelectionKeyCode={null}
						minZoom={0.1}
						onNodeClick={(_, { data: { node } }) => {
							setMenu(null);
							// A tag lights up only with a card or pill, so clicking it changes neither.
							if (!lightsUp(node)) return;
							select(
								editable &&
									(node.kind === "process" ||
										(node.kind === "stream" && node.wanted))
									? node.id
									: null,
							);
							pinNode(node.id);
						}}
						onNodeDoubleClick={(_, { data: { node } }) => {
							if (
								editable &&
								(node.kind === "process" || node.kind === "stream")
							) {
								setPopup(node.id);
							}
						}}
						onEdgeClick={(_, { id, data }) => {
							setMenu(null);
							select(data?.removable ? id : null);
							pinNode(null);
						}}
						onPaneClick={() => {
							setMenu(null);
							letGo();
							// A tap on a phone may leave the node it tapped before hovered.
							setHovered(null);
						}}
						onMoveStart={(event) => {
							// The line a menu shows would no longer meet its port.
							if (event) setMenu(null);
						}}
						onNodeMouseEnter={(_, { data: { node } }) => {
							if (lightsUp(node) && !dragFrom.current) setHovered(node.id);
						}}
						onNodeMouseLeave={() => setHovered(null)}
					>
						{/* The same dots as `dot-grid` in index.css, where there is no graph yet: 1 pixel across, 20 apart. */}
						<Background
							variant={BackgroundVariant.Dots}
							gap={20}
							size={1}
							color="var(--color-dot)"
						/>
						<ZoomButtons />
					</ReactFlow>
					{menu?.line && <DroppedLine {...menu.line} />}
					{/* The menus and popups that edit, which a read-only graph never opens. */}
					{actions && (
						<>
							{/* A line from an Ingredient's row can also gather it, or make it in place of what it draws from. */}
							{(menu?.kind === "make" || menu?.kind === "ingredient") && (
								<MakeMenu
									bundle={bundle}
									flowsheet={flowsheet}
									place={menu.place}
									picked={menu.picked}
									{...(menu.kind === "ingredient" && {
										title:
											"item" in menu.place
												? t("graph.ingredientFor", {
														item: nameOf(menu.place),
														process: draggedRecipe
															? outputItems(draggedRecipe)
																	.map(nameOf)
																	.join(" + ")
															: "",
													})
												: undefined,
										onGather: () => {
											closeMenu();
											actions.reconnect((flowsheet) =>
												gatherIngredient(bundle.tags, flowsheet, menu.place),
											);
										},
									})}
									onPickItem={(item) => setMenu({ ...menu, picked: item })}
									onMake={(item, recipe) => {
										closeMenu();
										if (menu.kind === "ingredient") {
											actions.remake({ ...menu.place, item }, recipe);
										} else {
											actions.expand({ ...menu.place, item }, recipe, {});
										}
									}}
									onNew={(item) => startNewRecipe({ ...menu.place, item })}
									at={menu.at}
									frame={menu.frame}
									onClose={closeMenu}
								/>
							)}
							{menu?.kind === "output" && (
								<GraphMenu
									title={t("graph.outputFrom", {
										item: nameOf(menu.place.item),
										machine: draggedRecipe?.machine ?? "",
									})}
									at={menu.at}
									frame={menu.frame}
									onClose={closeMenu}
								>
									<NewStreamChoice
										onPick={() => {
											closeMenu();
											const { process, item } = menu.place;
											actions.reconnect((flowsheet) =>
												setOutputStream(flowsheet, process, {
													item,
													stream: newStream(flowsheet.streams, item),
												}),
											);
										}}
									/>
								</GraphMenu>
							)}
							{popupNode?.kind === "process" && (
								<ProcessPopup
									bundle={bundle}
									flowsheet={flowsheet}
									node={popupNode}
									onFix={actions.fixProcess}
									onClose={closePopup}
								/>
							)}
							{popupNode?.kind === "stream" && (
								<StreamPopup
									bundle={bundle}
									flowsheet={flowsheet}
									node={popupNode}
									onFix={actions.fixStream}
									onClose={closePopup}
								/>
							)}
							{/* Saving, cancelling, or × all close it, back to the graph. */}
							{newRecipeFor && (
								<Popup title={t("recipes.newTitle")} onClose={closeNewRecipe}>
									<RecipeEditor
										recipe={null}
										starts={{ makes: newRecipeFor.item }}
										items={bundle.items}
										tags={bundle.tags}
										onSave={(saved) => {
											closeNewRecipe();
											actions.makeWithNewRecipe(newRecipeFor, saved);
										}}
										onCancel={closeNewRecipe}
									/>
								</Popup>
							)}
						</>
					)}
				</div>
			</LightingContext>
		</EditingContext>
	);
}

/** The menu that a line from `place` opens when dropped on empty space: a Stream's to make it, or what to do with the line. */
function menuFor(place: PortPlace) {
	switch (place.kind) {
		case "stream": {
			const { item, stream } = place;
			return { kind: "make", place: { item, stream }, picked: null } as const;
		}
		case "ingredient":
			return { kind: "ingredient", place: place.of, picked: null } as const;
		case "output": {
			const { process, item } = place;
			return { kind: "output", place: { process, item } } as const;
		}
	}
}

/**
 * Whether a key pressed at `target` is meant for something other than the
 * graph: a field the player types in, or a popup that is open.
 */
function isMeantElsewhere(target: EventTarget | null): boolean {
	if (document.querySelector("dialog[open]")) return true;
	return (
		target instanceof HTMLElement &&
		(target.isContentEditable ||
			["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName))
	);
}

/** Whether `element`, under the pointer, is the graph's empty space: no node, line, or button. */
function isEmptySpace(element: Element | null): boolean {
	return (
		!!element?.closest(".react-flow") &&
		!element.closest(
			".react-flow__node, .react-flow__edge, .react-flow__panel, .react-flow__edgelabel-renderer",
		)
	);
}

/** Whether `node` lights up with what makes it when pointed at or clicked: a card or a pill. */
function lightsUp(node: GraphNode): boolean {
	return node.kind === "process" || node.kind === "stream";
}

/** What a node is called for a screen reader. */
function roleOf(node: GraphNode) {
	switch (node.kind) {
		case "process":
			return "graph.process";
		case "stream":
			return node.wanted ? "graph.target" : "graph.stream";
		case "gather":
			return "graph.input";
		case "leftover":
			return "graph.leftover";
	}
}

/**
 * Where the nodes of `graph` go, laid out off the main thread once each has
 * its size in `sizes`, as measured once drawn. Only the graph's shape is laid
 * out, so a change to amounts that leaves the sizes alone keeps the layout.
 * While a new shape is being laid out, this is still the last layout. `fits`
 * counts the layouts with other nodes or lines than the one before. A layout
 * that fails is thrown to the error boundary around the graph.
 */
function useLayout(
	graph: Graph,
	sizes: Map<string, Size>,
): { layout: Layout | null; fits: number } {
	const shape = graph.nodes.every(({ id }) => sizes.has(id))
		? JSON.stringify(shapeOf(graph, sizes))
		: null;
	const [laidOut, setLaidOut] = useState<{
		layout: Layout | null;
		/** The IDs of the nodes and lines laid out. */
		of: string;
		fits: number;
	}>({ layout: null, of: "", fits: 0 });

	useEffect(() => {
		if (!shape) return;
		let current = true;
		const parsed = JSON.parse(shape) as GraphShape;
		const of = JSON.stringify([
			parsed.nodes.map(({ id }) => id),
			parsed.edges.map(({ id }) => id),
		]);
		layOutGraph(parsed, elkInWorker()).then(
			(layout) => {
				if (!current) return;
				setLaidOut((last) => ({
					layout,
					of,
					fits: last.of === of ? last.fits : last.fits + 1,
				}));
			},
			(error: unknown) => {
				if (current) {
					setLaidOut(() => {
						throw error;
					});
				}
			},
		);
		return () => {
			current = false;
		};
	}, [shape]);

	return { layout: laidOut.layout, fits: laidOut.fits };
}

/**
 * How big each node is drawn, by ID, as React Flow measures it, rounded up
 * to whole pixels. The nodes hand their sizes back to React Flow, which would
 * otherwise forget them each time they change.
 */
function useMeasuredSizes() {
	const [sizes, setSizes] = useState<Map<string, Size>>(() => new Map());
	const onNodesChange: OnNodesChange<FlowNode> = (changes) => {
		const measured = changes
			.getByType("dimensions")
			.flatMap(({ id, dimensions }) =>
				dimensions?.width && dimensions.height
					? [
							[
								id,
								{
									width: Math.ceil(dimensions.width),
									height: Math.ceil(dimensions.height),
								},
							] as const,
						]
					: [],
			);
		if (measured.length === 0) return;
		setSizes((last) => {
			const changed = measured.filter(([id, { width, height }]) => {
				const size = last.get(id);
				return size?.width !== width || size.height !== height;
			});
			return changed.length > 0 ? new Map([...last, ...changed]) : last;
		});
	};
	return { sizes, onNodesChange };
}

/**
 * A line, drawn along the route the layout gave it, with its bends rounded.
 * ELK routes it around the nodes in between, also when it points back left.
 * While it lights up it is thicker; while something else does, or a line is
 * dragged, it fades. Selected, it is blue and thicker, with a red × at its
 * middle that removes it. A wider, unseen stroke along it catches the
 * pointer: React Flow turns pointer events off on lines that can't be
 * selected.
 */
function Line({ id, data }: EdgeProps<FlowEdge>) {
	const { t } = useTranslation();
	const { highlight } = useContext(LightingContext);
	const { selected, drag, removeSelected } = useContext(EditingContext);
	if (!data) return null;
	const { route, color, tag, invalid, removable } = data;
	const on = highlight?.edges.has(id) ?? false;
	const isSelected = selected === id;
	const look = isSelected
		? { stroke: "var(--color-accent)", strokeWidth: 4 }
		: tag
			? {
					stroke:
						tag === "gather"
							? "var(--color-gather-line)"
							: "var(--color-faint)",
					strokeWidth: on ? highlightedWidth : 1.5,
					strokeDasharray: "3 3",
				}
			: {
					stroke: invalid ? "var(--color-danger-line)" : color,
					strokeWidth: on ? highlightedWidth : 2,
					...(invalid && { strokeDasharray: "6 4" }),
				};
	const path = routePath(route);
	const middle = midpoint(route);
	return (
		<>
			<path
				d={path}
				fill="none"
				strokeLinecap="round"
				style={{
					...look,
					opacity: drag ? faded : isSelected || !highlight || on ? 1 : faded,
					transition: "opacity 150ms, stroke-width 150ms",
				}}
			/>
			<path
				d={path}
				fill="none"
				stroke="transparent"
				strokeWidth={16}
				style={{
					pointerEvents: "stroke",
					cursor: removable ? "pointer" : "default",
				}}
			/>
			{isSelected && middle && (
				<EdgeLabelRenderer>
					<RemoveMark
						label={t("graph.removeConnection")}
						onRemove={removeSelected}
						style={{
							transform: `translate(-50%, -50%) translate(${middle.x}px, ${middle.y}px)`,
							pointerEvents: "all",
						}}
					/>
				</EdgeLabelRenderer>
			)}
		</>
	);
}

/** The point halfway along `route`, or null for a route with no length. */
function midpoint(route: Point[]): Point | null {
	const lengths = route.slice(1).map((to, i) => {
		const from = route[i];
		return from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
	});
	let left = lengths.reduce((sum, length) => sum + length, 0) / 2;
	for (const [i, length] of lengths.entries()) {
		const from = route[i];
		const to = route[i + 1];
		if (!from || !to) break;
		if (left <= length && length > 0) {
			return {
				x: from.x + ((to.x - from.x) * left) / length,
				y: from.y + ((to.y - from.y) * left) / length,
			};
		}
		left -= length;
	}
	return null;
}

/** An SVG path along `route`, with its bends rounded off. */
function routePath(route: Point[]): string {
	const [start] = route;
	if (!start) return "";
	const toward = (from: Point, to: Point, distance: number): Point => {
		const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
		return {
			x: from.x + ((to.x - from.x) * distance) / length,
			y: from.y + ((to.y - from.y) * distance) / length,
		};
	};
	let path = `M ${start.x} ${start.y}`;
	for (let i = 1; i < route.length; i++) {
		const [before, bend, after] = [route[i - 1], route[i], route[i + 1]];
		if (!before || !bend) continue;
		if (!after) {
			path += ` L ${bend.x} ${bend.y}`;
			continue;
		}
		const radius = Math.min(
			bendRadius,
			Math.hypot(bend.x - before.x, bend.y - before.y) / 2,
			Math.hypot(after.x - bend.x, after.y - bend.y) / 2,
		);
		const into = toward(bend, before, radius);
		const out = toward(bend, after, radius);
		path += ` L ${into.x} ${into.y} Q ${bend.x} ${bend.y} ${out.x} ${out.y}`;
	}
	return path;
}

/** The look of a dragged line: dashed blue. */
const dragLineLook = {
	fill: "none",
	stroke: "var(--color-accent)",
	strokeWidth: 2,
	strokeDasharray: "5 4",
	strokeLinecap: "round",
} as const;

/** The line the player drags from a port, following the pointer. */
function DragLine({
	fromX,
	fromY,
	fromPosition,
	toX,
	toY,
	toPosition,
}: ConnectionLineComponentProps<FlowNode>) {
	const [path] = getBezierPath({
		sourceX: fromX,
		sourceY: fromY,
		sourcePosition: fromPosition,
		targetX: toX,
		targetY: toY,
		targetPosition: toPosition,
	});
	return <path d={path} {...dragLineLook} />;
}

/** A line dropped on empty space, from its port to where it was dropped, while the menu it opened is open. */
function DroppedLine({ from, to }: { from: Point; to: Point }) {
	const middle = (from.x + to.x) / 2;
	return (
		<svg
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 z-10 size-full"
		>
			<path
				d={`M ${from.x} ${from.y} C ${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`}
				{...dragLineLook}
			/>
		</svg>
	);
}

/** +, −, and fit, stacked 16 pixels in from the bottom-left corner. */
function ZoomButtons() {
	const { t } = useTranslation();
	const { zoomIn, zoomOut, fitView } = useReactFlow();
	const button = (label: string, onClick: () => void, glyph: ReactNode) => (
		<button
			type="button"
			aria-label={label}
			onClick={onClick}
			className="flex size-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-soft shadow-card hover:bg-hover"
		>
			{glyph}
		</button>
	);
	return (
		<Panel
			position="bottom-left"
			role="group"
			aria-label={t("graph.zoom")}
			className="flex flex-col gap-1"
			// React Flow's own margin is 15 pixels, in a layer that outranks Tailwind's.
			style={{ margin: 16 }}
		>
			{button(t("graph.zoomIn"), () => void zoomIn(), <PlusGlyph />)}
			{button(t("graph.zoomOut"), () => void zoomOut(), <MinusGlyph />)}
			{button(
				t("graph.fitView"),
				() => void fitView(fitViewOptions),
				<FitGlyph />,
			)}
		</Panel>
	);
}
