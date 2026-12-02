import { execFile } from "node:child_process";
import type { EditToolDetails, ExtensionAPI, Theme, ToolRenderers } from "@earendil-works/pi-coding-agent";
import { Box, Text, truncateToWidth, type Component } from "@earendil-works/pi-tui";

/** Render just this edit's patch, using the same Delta options as LazyGit. */
async function renderWithDelta(patch: string, width: number, cwd: string, signal: AbortSignal): Promise<string | undefined> {
	return new Promise<string | undefined>((resolve) => {
		const child = execFile(
			"delta",
			["--dark", "--paging=never", "--tabs=4", "--true-color=always", `--width=${width}`],
			{
				cwd,
				signal,
				encoding: "utf8",
				timeout: 2000,
				maxBuffer: 4 * 1024 * 1024,
			},
			(error, stdout) => {
				// Keep colors, but discard terminal erase commands inside Pi's layout.
				const output = error ? undefined : stdout.replace(/\x1b\[[0-2]?K/g, "").trimEnd();
				resolve(output || undefined);
			},
		);
		// Delta may exit before stdin is written (for example, if not installed).
		child.stdin?.on("error", () => {});
		child.stdin?.end(patch);
	}).catch(() => undefined);
}

const DELTA_CONCURRENCY = 2;
const RESIZE_DEBOUNCE_MS = 40;

type DeltaJob = (signal: AbortSignal) => Promise<void>;

/** Defer work until after layout, then favor the last rendered (usually bottommost) diffs. */
class DeltaQueue {
	private readonly pending = new Map<object, DeltaJob>();
	private readonly active = new Map<object, AbortController>();
	private timer: ReturnType<typeof setTimeout> | undefined;
	private disposed = false;

	enqueue(owner: object, job: DeltaJob): void {
		if (this.disposed) return;
		this.pending.delete(owner);
		this.pending.set(owner, job);
		this.active.get(owner)?.abort();
		// Coalesce a layout pass and give rapid resize events time to settle.
		clearTimeout(this.timer);
		this.schedule(RESIZE_DEBOUNCE_MS);
	}

	dispose(): void {
		this.disposed = true;
		clearTimeout(this.timer);
		this.pending.clear();
		for (const controller of this.active.values()) controller.abort();
	}

	private schedule(delay: number): void {
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.drain();
		}, delay);
	}

	private drain(): void {
		if (this.disposed) return;
		while (this.active.size < DELTA_CONCURRENCY) {
			const next = Array.from(this.pending.entries())
				.reverse()
				.find(([owner]) => !this.active.has(owner));
			if (!next) return;
			const [owner, job] = next;
			const controller = new AbortController();
			this.pending.delete(owner);
			this.active.set(owner, controller);
			void job(controller.signal).finally(() => {
				this.active.delete(owner);
				// Yield between batches rather than starting processes inside a render.
				if (!this.disposed && this.timer === undefined) this.schedule(0);
			});
		}
	}
}

/** Restore the surrounding background after resets without replacing Delta's change colors. */
function createDiffBackground(theme: Theme): (line: string) => string {
	const start = theme.bg("customMessageBg", "").replace(/\x1b\[49m$/, "");
	return (line) =>
		theme.bg(
			"customMessageBg",
			line.replace(/\x1b\[(?:0|49)?m/g, (reset) => reset + start),
		);
}

/** Cache Delta output by width without blocking Pi's synchronous render loop. */
class DeltaDiff implements Component {
	private width: number | undefined;
	private generation = 0;
	private hasOutput = false;
	private renderedLines: string[] | undefined;
	private readonly text: Text;

	constructor(
		readonly patch: string,
		readonly cwd: string,
		readonly padding: number,
		private fallback: Component,
		private background: (line: string) => string,
		private readonly requestRender: () => void,
		private readonly queue: DeltaQueue,
	) {
		this.text = new Text("", padding, 0);
	}

	render(width: number): string[] {
		if (this.width !== width) {
			this.width = width;
			this.renderedLines = undefined;
			const generation = ++this.generation;
			const contentWidth = Math.max(1, width - this.padding * 2);
			this.queue.enqueue(this, (signal) => this.load(contentWidth, generation, signal));
		}

		// Preserve array identity so Pi's parent containers can reuse their caches too.
		if (this.renderedLines) return this.renderedLines;
		const component = this.hasOutput ? this.text : this.fallback;
		this.renderedLines = component.render(width).map((line) => this.background(truncateToWidth(line, width)));
		return this.renderedLines;
	}

	updatePresentation(fallback: Component, background: (line: string) => string): void {
		this.fallback = fallback;
		this.background = background;
		this.invalidate();
	}

	invalidate(): void {
		this.renderedLines = undefined;
		this.text.invalidate();
		this.fallback.invalidate();
	}

	private async load(width: number, generation: number, signal: AbortSignal): Promise<void> {
		const output = await renderWithDelta(this.patch, width, this.cwd, signal);
		if (signal.aborted || generation !== this.generation) return;

		this.hasOutput = output !== undefined;
		if (output !== undefined) this.text.setText(`\n${output}`);
		this.renderedLines = undefined;
		this.requestRender();
	}
}

export default function (pi: ExtensionAPI): void {
	const queue = new DeltaQueue();
	pi.on("session_shutdown", () => queue.dispose());

	pi.registerToolRenderer((toolName, next) => {
		const original = next();
		if (toolName !== "edit") return original;

		return {
			...original,
			renderShell: "self",
			renderCall(args, theme, context) {
				// Resolver arguments are unknown and may be incomplete while streaming.
				const path = args && typeof args === "object" && "path" in args && typeof args.path === "string" ? args.path : "…";
				// Don't use the built-in call renderer: it embeds a duplicate diff preview.
				const background = context.isError ? "toolErrorBg" : context.executionStarted && !context.isPartial ? "toolSuccessBg" : "toolPendingBg";
				const box = new Box(context.outputPad, 1, (text) => theme.bg(background, text));
				box.addChild(new Text(`${theme.fg("toolTitle", theme.bold("edit"))} ${theme.fg("accent", path)}`, 0, 0));
				return box;
			},
			renderResult(result, options, theme, context) {
				// Never pass our DeltaDiff as lastComponent to the built-in renderer.
				const fallback =
					original?.renderResult?.(result, options, theme, { ...context, lastComponent: undefined }) ??
					new Text(
						result.content
							.filter((item) => item.type === "text")
							.map((item) => item.text)
							.join("\n"),
						context.outputPad,
						0,
					);
				const details = result.details as Partial<EditToolDetails> | undefined;
				const patch = details?.patch;
				if (context.isError || options.isPartial || typeof patch !== "string" || !patch) return fallback;

				const background = createDiffBackground(theme);
				// Reuse the async cache when Pi rerenders after Delta finishes.
				const previous = context.lastComponent;
				if (previous instanceof DeltaDiff && previous.patch === patch && previous.cwd === context.cwd && previous.padding === context.outputPad) {
					previous.updatePresentation(fallback, background);
					return previous;
				}

				return new DeltaDiff(patch, context.cwd, context.outputPad, fallback, background, context.invalidate, queue);
			},
		} satisfies ToolRenderers;
	});
}
