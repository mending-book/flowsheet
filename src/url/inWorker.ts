import { DecodeError } from "./codec";
import { shareTasks } from "./share";
import type { ShareAnswer, ShareTask } from "./shareWorker";

// Writes and reads share links in a web worker (`shareWorker.ts`), so the page
// stays responsive while it takes most of a second for a large Bundle. The
// worker starts on first use. Where there is no worker, as in tests, or it
// can't start, such as on a page left open across a new release, the work is
// done here instead.

type Task = ShareTask["task"];

let worker: Worker | undefined;
/** Whether a worker failed to start, after which the work is done here. */
let failed = false;
let nextId = 0;
const waiting = new Map<
	number,
	{
		task: Task;
		fragment: string;
		resolve: (fragment: string) => void;
		reject: (reason: Error) => void;
	}
>();

/**
 * The fragment of the share link Copy link copies for the Bundle in the
 * page's fragment `address`, as `shareFragment` makes it.
 */
export function shareInWorker(address: string): Promise<string> {
	return run("share", address);
}

/**
 * The page's fragment for the Bundle in the share link's fragment `shared`,
 * as `addressFragment` makes it.
 */
export function addressInWorker(shared: string): Promise<string> {
	return run("address", shared);
}

function runHere(task: Task, fragment: string): Promise<string> {
	return shareTasks[task](fragment);
}

function run(task: Task, fragment: string): Promise<string> {
	if (typeof Worker === "undefined" || failed) return runHere(task, fragment);
	worker ??= startWorker();
	const id = nextId++;
	return new Promise((resolve, reject) => {
		waiting.set(id, { task, fragment, resolve, reject });
		worker?.postMessage({ id, task, fragment } satisfies ShareTask);
	});
}

function startWorker(): Worker {
	const started = new Worker(new URL("./shareWorker.ts", import.meta.url), {
		type: "module",
	});
	started.addEventListener("message", ({ data }: MessageEvent<ShareAnswer>) => {
		const task = waiting.get(data.id);
		waiting.delete(data.id);
		if (!task) return;
		if ("fragment" in data) task.resolve(data.fragment);
		else task.reject(new DecodeError(data.failed));
	});
	// A worker whose script can't load never answers: do its tasks here.
	started.addEventListener("error", (event) => {
		console.error("The share worker failed", event);
		started.terminate();
		failed = true;
		worker = undefined;
		for (const { task, fragment, resolve, reject } of waiting.values()) {
			runHere(task, fragment).then(resolve, reject);
		}
		waiting.clear();
	});
	return started;
}
