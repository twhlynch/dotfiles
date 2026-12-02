import type {
	EditToolDetails,
	EditToolInput,
	ExtensionAPI,
	Theme,
	ToolRenderers,
} from "@earendil-works/pi-coding-agent";
import { type Component, Box, Text, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { RenderQueue, runFormatter } from "./lib/async-render.js";

/** Render just this edit's patch, using the same Delta options as LazyGit. */
async function renderWithDelta(patch: string, width: number, cwd: string, signal: AbortSignal) {
	const output = await runFormatter(
		"delta",
		["--dark", "--paging=never", "--tabs=4", "--true-color=always", `--width=${width}`],
		patch,
		{
			cwd,
			signal,
			maxBuffer: 4 * 1024 * 1024,
		},
	);
	return output?.trimEnd() || undefined;
}

/** Restore the surrounding background after resets without replacing Delta's change colors. */
function createDiffBackground(theme: Theme) {
	const start = theme.bg("customMessageBg", "").replace(/\x1b\[49m$/, "");
	return (line: string) =>
		theme.bg(
			"customMessageBg",
			line.replace(/\x1b\[(?:0|49)?m/g, (reset) => reset + start),
		);
}

/** Delta restores the line's base background after any emphasized spans. */
function diffLineBackground(line: string) {
	let background = "";
	for (const match of line.matchAll(/\x1b\[([\d;]*)m/g)) {
		const codes = match[1].split(";").map(Number);
		for (let index = 0; index < codes.length; index++) {
			const code = codes[index];
			if (code === 38 || code === 48) {
				const length = codes[index + 1] === 2 ? 5 : 3;
				if (code === 48) background = `\x1b[${codes.slice(index, index + length).join(";")}m`;
				index += length - 1;
			} else if ((code >= 40 && code <= 47) || (code >= 100 && code <= 107)) {
				background = `\x1b[${code}m`;
			}
		}
	}
	return background;
}

function diffLayout(width: number, padding: number) {
	const margin = Math.min(padding, Math.max(0, Math.floor((width - 1) / 2)));
	return { contentWidth: Math.max(1, width - margin * 2), gutter: " ".repeat(margin) };
}

/** Fill each visual row after wrapping, keeping the outer padding uncolored. */
function wrapDiff(output: string, width: number, padding: number) {
	const { contentWidth, gutter } = diffLayout(width, padding);
	return output.split("\n").flatMap((line) => {
		const background = diffLineBackground(line);
		return wrapTextWithAnsi(line, contentWidth).map((wrapped) => {
			const content = truncateToWidth(wrapped, contentWidth, "");
			const fill = " ".repeat(Math.max(0, contentWidth - visibleWidth(content)));
			return `${gutter}${content}\x1b[0m${background}${fill}\x1b[0m${gutter}`;
		});
	});
}

/** Cache Delta output by width without blocking Pi's synchronous render loop. */
class DeltaDiff implements Component {
	private width: number | undefined;
	private generation = 0;
	private output: string | undefined;
	private renderedLines: string[] | undefined;

	constructor(
		readonly patch: string,
		readonly cwd: string,
		readonly padding: number,
		private fallback: Component,
		private background: (line: string) => string,
		private readonly requestRender: () => void,
		private readonly queue: RenderQueue,
	) {}

	render(width: number) {
		if (this.width !== width) {
			this.width = width;
			this.renderedLines = undefined;
			const generation = ++this.generation;
			const { contentWidth } = diffLayout(width, this.padding);
			this.queue.enqueue(this, (signal) => this.load(contentWidth, generation, signal));
		}

		// Preserve array identity so Pi's parent containers can reuse their caches too.
		if (this.renderedLines) return this.renderedLines;
		const lines =
			this.output === undefined ? this.fallback.render(width) : wrapDiff(this.output, width, this.padding);
		this.renderedLines = lines.map((line) => this.background(truncateToWidth(line, width)));
		return this.renderedLines;
	}

	updatePresentation(fallback: Component, background: (line: string) => string) {
		this.fallback = fallback;
		this.background = background;
		this.invalidate();
	}

	invalidate() {
		this.renderedLines = undefined;
		this.fallback.invalidate();
	}

	private async load(width: number, generation: number, signal: AbortSignal) {
		const output = await renderWithDelta(this.patch, width, this.cwd, signal);
		if (signal.aborted || generation !== this.generation) return;

		this.output = output === undefined ? undefined : `\n${output}`;
		this.renderedLines = undefined;
		this.requestRender();
	}
}

export default function (pi: ExtensionAPI) {
	const queue = new RenderQueue({ debounceMs: 40 });
	pi.on("session_shutdown", () => queue.dispose());

	pi.registerToolRenderer((toolName, next) => {
		const original = next();
		if (toolName !== "edit") return original;

		return {
			...original,
			renderShell: "self",
			renderCall(args, theme, context) {
				const { path } = (args ?? {}) as Partial<EditToolInput>;
				const background = context.isError
					? "toolErrorBg"
					: context.executionStarted && !context.isPartial
						? "toolSuccessBg"
						: "toolPendingBg";

				// The built-in call renderer embeds a duplicate diff preview.
				const title = theme.fg("toolTitle", theme.bold("edit"));
				const box = new Box(context.outputPad, 1, (text) => theme.bg(background, text));
				box.addChild(new Text(`${title} ${theme.fg("accent", path || "…")}`, 0, 0));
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
				const { patch } = (result.details ?? {}) as Partial<EditToolDetails>;
				if (context.isError || options.isPartial || typeof patch !== "string" || !patch) return fallback;

				const background = createDiffBackground(theme);
				// Reuse the async cache when Pi rerenders after Delta finishes.
				const previous = context.lastComponent;
				if (
					previous instanceof DeltaDiff &&
					previous.patch === patch &&
					previous.cwd === context.cwd &&
					previous.padding === context.outputPad
				) {
					previous.updatePresentation(fallback, background);
					return previous;
				}

				return new DeltaDiff(
					patch,
					context.cwd,
					context.outputPad,
					fallback,
					background,
					context.invalidate,
					queue,
				);
			},
		} satisfies ToolRenderers;
	});
}
