import { shareTasks } from "./share";

// The web worker that writes and reads share links (ADR-0015), which takes
// most of a second for a large Bundle, so the page never freezes. `inWorker.ts`
// sends it the tasks.

/** A task for the worker: a page's URL fragment to turn into a share link's, or a share link's to turn into the page's. */
export interface ShareTask {
	id: number;
	task: keyof typeof shareTasks;
	fragment: string;
}

/** The worker's answer to the task with the same `id`: the fragment, or why there is none. */
export type ShareAnswer =
	| { id: number; fragment: string }
	| { id: number; failed: string };

addEventListener("message", async ({ data }: MessageEvent<ShareTask>) => {
	const { id, task, fragment } = data;
	let answer: ShareAnswer;
	try {
		answer = { id, fragment: await shareTasks[task](fragment) };
	} catch (error) {
		answer = {
			id,
			failed: error instanceof Error ? error.message : String(error),
		};
	}
	postMessage(answer);
});
