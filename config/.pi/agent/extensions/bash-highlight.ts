import {
	type BashToolInput,
	type ExtensionAPI,
	type Theme,
	type ToolRenderers,
	highlightCode,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { RenderQueue, runFormatter } from "./lib/async-render.js";

/** Keep Bat's syntax colors without changing the surrounding tool background. */
function foregroundOnly(text: string) {
	return text.replace(/\x1b\[([\d;]*)m/g, (_escape, parameters: string) => {
		const codes = parameters === "" ? [0] : parameters.split(";").map(Number);
		const foreground: number[] = [];
		for (let index = 0; index < codes.length; index++) {
			const code = codes[index];
			if (code === 38 || code === 48) {
				const length = codes[index + 1] === 2 ? 5 : 3;
				if (code === 38) foreground.push(...codes.slice(index, index + length));
				index += length - 1;
			} else if (code === 0) {
				foreground.push(39);
			} else if ((code >= 30 && code <= 37) || code === 39 || (code >= 90 && code <= 97)) {
				foreground.push(code);
			}
		}
		return foreground.length ? `\x1b[${foreground.join(";")}m` : "";
	});
}

async function highlightWithBat(command: string, cwd: string, signal: AbortSignal) {
	const output = await runFormatter(
		"bat",
		[
			"--language=PiBash",
			"--theme=Vague",
			"--style=plain",
			"--color=always",
			"--paging=never",
			"--wrap=never",
			"--tabs=4",
		],
		command,
		{
			cwd,
			signal,
		},
	);
	if (!output) return undefined;
	return foregroundOnly(output).replace(/\r?\n$/, "") || undefined;
}

/** Row-local caches survive redraws; width changes never need another Bat process. */
class BashCall extends Text {
	command: string | undefined;
	cwd: string | undefined;
	highlighted: string | undefined;
	requested = false;
	generation = 0;
	fallbackTheme: Theme | undefined;
	fallback: string | undefined;
	content: string | undefined;
}

export default function (pi: ExtensionAPI) {
	const queue = new RenderQueue();
	pi.on("session_shutdown", () => queue.dispose());

	pi.registerToolRenderer((toolName, next) => {
		const original = next();
		if (toolName !== "bash") return original;

		return {
			...original,
			renderCall(args, theme, context) {
				const { command, timeout } = (args ?? {}) as Partial<BashToolInput>;
				const text = context.lastComponent instanceof BashCall ? context.lastComponent : new BashCall("", 0, 0);

				if (text.command !== command || text.cwd !== context.cwd) {
					queue.cancel(text);
					text.generation++;
					text.command = command;
					text.cwd = context.cwd;
					text.highlighted = undefined;
					text.fallback = undefined;
					text.requested = false;
				}

				// Restored rows have final results but Pi leaves argsComplete false.
				const complete = context.argsComplete || !context.isPartial;
				if (command && complete && !text.requested) {
					text.requested = true;
					const generation = text.generation;
					queue.enqueue(text, async (signal) => {
						const highlighted = await highlightWithBat(command, context.cwd, signal);
						if (signal.aborted || generation !== text.generation || highlighted === undefined) return;
						text.highlighted = highlighted;
						context.invalidate();
					});
				}

				// Paint immediately, without re-highlighting on every output update.
				if (
					command &&
					text.highlighted === undefined &&
					(text.fallback === undefined || text.fallbackTheme !== theme)
				) {
					text.fallback = highlightCode(command, "bash").join("\n");
					text.fallbackTheme = theme;
				}

				let content = theme.fg("toolTitle", theme.bold("$ "));
				content += command ? (text.highlighted ?? text.fallback ?? command) : theme.fg("muted", "…");
				if (timeout !== undefined) content += theme.fg("muted", ` (timeout: ${timeout}s)`);

				if (text.content !== content) {
					text.content = content;
					text.setText(content);
				}
				return text;
			},
		} satisfies ToolRenderers;
	});
}
