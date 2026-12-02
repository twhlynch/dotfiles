import { execFile } from "node:child_process";
import { visibleWidth } from "@earendil-works/pi-tui";

type RenderJob = (signal: AbortSignal) => Promise<void>;

/** Defer subprocess work until after layout, favoring the last rendered rows. */
export class RenderQueue {
	private readonly pending = new Map<object, RenderJob>();
	private readonly active = new Map<object, AbortController>();
	private readonly concurrency: number;
	private readonly debounceMs: number;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private disposed = false;

	constructor({ concurrency = 2, debounceMs = 0 } = {}) {
		this.concurrency = concurrency;
		this.debounceMs = debounceMs;
	}

	enqueue(owner: object, job: RenderJob) {
		if (this.disposed) return;
		this.cancel(owner);
		this.pending.set(owner, job);
		if (this.debounceMs > 0) {
			clearTimeout(this.timer);
			this.timer = undefined;
		}
		this.schedule(this.debounceMs);
	}

	cancel(owner: object) {
		this.pending.delete(owner);
		this.active.get(owner)?.abort();
	}

	dispose() {
		this.disposed = true;
		clearTimeout(this.timer);
		this.pending.clear();
		for (const controller of this.active.values()) controller.abort();
	}

	private schedule(delay = 0) {
		if (this.disposed || this.timer !== undefined || this.pending.size === 0) return;
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.drain();
		}, delay);
	}

	private drain() {
		if (this.disposed) return;
		while (this.active.size < this.concurrency) {
			const next = Array.from(this.pending.entries())
				.reverse()
				.find(([owner]) => !this.active.has(owner));
			if (!next) return;
			const [owner, job] = next;
			const controller = new AbortController();
			this.pending.delete(owner);
			this.active.set(owner, controller);
			void this.run(owner, job, controller.signal);
		}
	}

	private async run(owner: object, job: RenderJob, signal: AbortSignal) {
		try {
			if (!signal.aborted) await job(signal);
		} catch {
			// Keep the immediate fallback visible if a renderer fails.
		} finally {
			this.active.delete(owner);
			this.schedule();
		}
	}
}

/** Replace erase-to-EOL with spaces while the formatter's background is still active. */
function fillLines(output: string, width: number) {
	return output
		.split("\n")
		.map((line) => {
			let addedWidth = 0;
			return line.replace(/\x1b\[(?:0)?K/g, (_escape, offset: number) => {
				const spaces = Math.max(0, width - visibleWidth(line.slice(0, offset)) - addedWidth);
				addedWidth += spaces;
				return " ".repeat(spaces);
			});
		})
		.join("\n");
}

/** Run a bounded formatter, preserving ANSI colors but not terminal erase commands. */
export async function runFormatter(
	file: string,
	args: string[],
	input: string,
	{
		cwd,
		signal,
		maxBuffer = 2 * 1024 * 1024,
		width,
	}: {
		cwd: string;
		signal: AbortSignal;
		maxBuffer?: number;
		width?: number;
	},
) {
	return new Promise<string | undefined>((resolve) => {
		const child = execFile(
			file,
			args,
			{ cwd, signal, encoding: "utf8", timeout: 2000, maxBuffer },
			(error, stdout) => {
				if (error) return resolve(undefined);
				const output = width === undefined ? stdout : fillLines(stdout, width);
				resolve(output.replace(/\x1b\[[0-2]?K/g, ""));
			},
		);
		// A missing or cancelled formatter can exit before stdin is written.
		child.stdin?.on("error", () => {});
		child.stdin?.end(input);
	}).catch(() => undefined);
}
