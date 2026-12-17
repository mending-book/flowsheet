import { DecodeError, isInLinkVersion, linkTasks } from "./codec";
import type { LinkAnswer, LinkTask } from "./linkWorker";

// Writes and reads links in a web worker (`linkWorker.ts`), so the page stays
// responsive while it takes most of a second for a large Bundle. The worker
// starts on first use. Where there is no worker, as in tests, or it can't
// start, such as on a page left open across a new release, the work is done
// here instead.

type Task = LinkTask["task"];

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
 * The URL fragment Copy link copies for the Bundle in the address bar's
 * fragment `address`, as `linkFragment` makes it.
 */
export function linkInWorker(address: string): Promise<string> {
	return run("link", address);
}

/**
 * The URL fragment the address bar shows once the link fragment `link` is
 * open, as `addressFragment` makes it. Only a link in the version made for
 * links needs the worker.
 */
export function addressInWorker(link: string): Promise<string> {
	return isInLinkVersion(link) ? run("address", link) : Promise.resolve(link);
}

function runHere(task: Task, fragment: string): Promise<string> {
	return linkTasks[task](fragment);
}

function run(task: Task, fragment: string): Promise<string> {
	if (typeof Worker === "undefined" || failed) return runHere(task, fragment);
	worker ??= startWorker();
	const id = nextId++;
	return new Promise((resolve, reject) => {
		waiting.set(id, { task, fragment, resolve, reject });
		worker?.postMessage({ id, task, fragment } satisfies LinkTask);
	});
}

function startWorker(): Worker {
	const started = new Worker(new URL("./linkWorker.ts", import.meta.url), {
		type: "module",
	});
	started.addEventListener("message", ({ data }: MessageEvent<LinkAnswer>) => {
		const task = waiting.get(data.id);
		waiting.delete(data.id);
		if (!task) return;
		if ("fragment" in data) task.resolve(data.fragment);
		else task.reject(new DecodeError(data.failed));
	});
	// A worker whose script can't load never answers: do its tasks here.
	started.addEventListener("error", (event) => {
		console.error("The link worker failed", event);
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
