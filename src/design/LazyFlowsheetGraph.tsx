import { Component, lazy, type ReactNode, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { graphFrameClass } from "../styles";
import type { GraphProps } from "./FlowsheetGraph";

/**
 * React Flow and ELK load only when a graph is first drawn, so the app's
 * first load stays small.
 */
const FlowsheetGraph = lazy(() =>
	import("./FlowsheetGraph").then(({ FlowsheetGraph }) => ({
		default: FlowsheetGraph,
	})),
);

/**
 * The Flowsheet's graph, once its code has loaded. When it can't be drawn,
 * because its code or its layout failed to load, it says so, and the rest of
 * the workspace goes on working.
 */
export function LazyFlowsheetGraph(props: GraphProps) {
	return (
		<GraphBoundary readOnly={props.actions === null}>
			<Suspense fallback={<div className={graphFrameClass} />}>
				<FlowsheetGraph {...props} />
			</Suspense>
		</GraphBoundary>
	);
}

class GraphBoundary extends Component<
	{ children: ReactNode; readOnly: boolean },
	{ failed: boolean }
> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override componentDidCatch(error: unknown) {
		console.error(error);
	}

	override render() {
		return this.state.failed ? (
			<GraphFailed readOnly={this.props.readOnly} />
		) : (
			this.props.children
		);
	}
}

/**
 * Says the graph couldn't be drawn, and where the results still show: in the
 * left panel, or above a read-only graph, which is a phone's.
 */
function GraphFailed({ readOnly }: { readOnly: boolean }) {
	const { t } = useTranslation();
	return (
		<div className={`${graphFrameClass} flex items-center justify-center`}>
			<p role="alert" className="p-4 text-ink-soft">
				{readOnly ? t("phone.graphFailed") : t("graph.failed")}
			</p>
		</div>
	);
}

/** Where the graph goes while there is nothing to draw. */
export function EmptyGraph() {
	return <div className={`${graphFrameClass} dot-grid`} />;
}
