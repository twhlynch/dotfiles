import { CustomEditor, type ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	let restoreEditor: (() => void) | undefined;

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;

		const previous = ctx.ui.getEditorComponent();
		ctx.ui.setEditorComponent((tui, theme, keybindings) => {
			const editor = previous?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings);

			// session_start runs before keybinding reload, so refresh first.
			keybindings.reload();
			for (const [command, keys] of Object.entries(keybindings.getUserBindings())) {
				if (!command.startsWith("/")) continue;
				for (const key of typeof keys === "string" ? [keys] : (keys ?? [])) {
					pi.registerShortcut(key, {
						description: command,
						handler: () => editor.onSubmit?.(command),
					});
				}
			}
			return editor;
		});

		const installed = ctx.ui.getEditorComponent();
		restoreEditor = () => {
			if (ctx.ui.getEditorComponent() === installed) ctx.ui.setEditorComponent(previous);
		};
	});

	pi.on("session_shutdown", () => restoreEditor?.());
}
