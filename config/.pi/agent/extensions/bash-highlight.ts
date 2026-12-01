import { type BashToolInput, type ExtensionAPI, highlightCode } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";

export default function (pi: ExtensionAPI) {
	pi.registerToolRenderer((toolName, next) => {
		const original = next();
		if (toolName !== "bash") return original;

		return {
			...original,
			renderCall(args, theme, context) {
				const { command, timeout } = (args ?? {}) as Partial<BashToolInput>;

				let content = theme.fg("toolTitle", theme.bold("$ "));
				content += command ? highlightCode(command, "bash").join("\n") : theme.fg("muted", "…");

				if (timeout !== undefined) {
					content += theme.fg("muted", ` (timeout: ${timeout}s)`);
				}

				const text = context.lastComponent instanceof Text ? context.lastComponent : new Text("", 0, 0);
				text.setText(content);
				return text;
			},
		};
	});
}
