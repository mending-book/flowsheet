import { addressFragment, linkFragment } from "./codec";

// The web worker that writes and reads links in the format version made for
// them (ADR-0015), which takes most of a second for a large Bundle, so the
// page never freezes. `inWorker.ts` sends it the tasks.

/** A task for the worker: a URL fragment to turn into the one Copy link copies, or into the one the address bar shows. */
export interface LinkTask {
	id: number;
	task: "link" | "address";
	fragment: string;
}

/** The worker's answer to the task with the same `id`: the fragment, or why there is none. */
export type LinkAnswer =
	| { id: number; fragment: string }
	| { id: number; failed: string };

addEventListener("message", async ({ data }: MessageEvent<LinkTask>) => {
	const { id, task, fragment } = data;
	let answer: LinkAnswer;
	try {
		answer = {
			id,
			fragment: await (task === "link" ? linkFragment : addressFragment)(
				fragment,
			),
		};
	} catch (error) {
		answer = {
			id,
			failed: error instanceof Error ? error.message : String(error),
		};
	}
	postMessage(answer);
});
