import ElkConstructor, { type ELK } from "elkjs/lib/elk-api.js";
import workerUrl from "elkjs/lib/elk-worker.min.js?url";

let elk: Pick<ELK, "layout"> | undefined;

/**
 * ELK running in a web worker, so laying out a large graph never holds up the
 * page. The worker starts on first use, when the Design screen first draws a
 * graph.
 */
export function elkInWorker(): Pick<ELK, "layout"> {
	elk ??= startElk();
	return elk;
}

function startElk(): Pick<ELK, "layout"> {
	// A worker whose script can't load, such as on a page left open across a
	// new release, never answers. ELK doesn't notice, so its layouts fail here.
	let fail: (reason: Error) => void = () => {};
	const failed = new Promise<never>((_, reject) => {
		fail = reject;
	});
	failed.catch(() => {});
	const inWorker = new ElkConstructor({
		workerFactory: () => {
			const worker = new Worker(workerUrl);
			worker.addEventListener("error", (event) =>
				fail(new Error("ELK's web worker failed", { cause: event })),
			);
			return worker;
		},
	});
	return {
		layout: (graph, args) =>
			Promise.race([inWorker.layout(graph, args), failed]),
	};
}
