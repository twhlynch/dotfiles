import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
	Image,
	ProcessTerminal,
	type TUI,
	deleteKittyImage,
	getCapabilities,
	resetCapabilitiesCache,
} from "@earendil-works/pi-tui";
import {
	MAX_IMAGE_CELLS,
	OUTPUT_TOKEN,
	PLACEHOLDER,
	foregroundAfter,
	kittyControls,
	kittyImageSize,
	placeholderImageId,
	placeholderRows,
	virtualImageUpload,
	wrapKitty,
} from "./lib/kitty-placeholders.js";

type Preview = { nativeTransmission: string; transmission: string; placeholderLines: string[] };

// Requires a Unicode-placeholder-capable terminal and `allow-passthrough all` in tmux.
export default function (pi: ExtensionAPI) {
	let cleanup: (() => void) | undefined;
	let ui: TUI | undefined;

	// Do not retain payloads after Pi discards their native image components.
	const componentPreviews = new WeakMap<Image, Preview>();
	const previewsById = new Map<number, WeakRef<Preview>>();
	const uploadedPreviews = new Map<number, WeakRef<Preview>>();
	// Refreshing upload state must not lose ownership of terminal IDs needed for cleanup.
	const ownedImageIds = new Set<number>();

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui" || !process.env.TMUX || cleanup) return;

		const settings = pi.getSettings() as { terminal?: { images?: string | boolean } };
		const configuredProtocol = settings.terminal?.images;
		const previousProtocol = process.env.PI_IMAGE_PROTOCOL;
		const effectiveProtocol =
			configuredProtocol !== undefined && configuredProtocol !== "auto"
				? configuredProtocol
				: previousProtocol?.toLowerCase();
		if (
			effectiveProtocol === false ||
			effectiveProtocol === "none" ||
			effectiveProtocol === "0" ||
			effectiveProtocol === "iterm2"
		)
			return;

		const knownOuterTerminal = process.env.GHOSTTY_RESOURCES_DIR || process.env.KITTY_WINDOW_ID;
		if (!knownOuterTerminal && effectiveProtocol !== "kitty") return;

		process.env.PI_IMAGE_PROTOCOL = "kitty";
		resetCapabilitiesCache();

		const originalRender = Image.prototype.render;
		const originalWrite = ProcessTerminal.prototype.write;
		let lastTerminal: ProcessTerminal | undefined;
		let foreground: number | undefined;

		const render: typeof originalRender = function (this: Image, width) {
			// Pi still handles decoding, PNG conversion, dimensions, scaling, and image IDs.
			const nativeLines = originalRender.call(this, Math.min(width, MAX_IMAGE_CELLS + 2));
			if (getCapabilities().images !== "kitty") return nativeLines;

			const id = this.getImageId();
			const nativeTransmission = nativeLines[0] ?? "";
			const size = kittyImageSize(nativeTransmission);
			if (!id || !size) return nativeLines;

			let preview = componentPreviews.get(this);
			if (preview?.nativeTransmission !== nativeTransmission) {
				preview = {
					nativeTransmission,
					transmission: virtualImageUpload(nativeTransmission),
					placeholderLines: placeholderRows(id, size.columns, size.rows),
				};
				componentPreviews.set(this, preview);
			}

			if (previewsById.get(id)?.deref() !== preview) previewsById.set(id, new WeakRef(preview));
			return preview.placeholderLines;
		};

		const write: typeof originalWrite = function (this: ProcessTerminal, data) {
			lastTerminal = this;
			if (data.includes("\x1b[?1049h")) uploadedPreviews.clear();

			const output = data.replace(OUTPUT_TOKEN, (token) => {
				if (token.startsWith("\x1bPtmux;")) return token;

				if (token.startsWith("\x1b_G")) {
					const controls = kittyControls(token);
					if (controls.a === "d" && (controls.d === "i" || controls.d === "I")) {
						const id = Number(controls.i);
						uploadedPreviews.delete(id);
						if (controls.d === "I") ownedImageIds.delete(id);
					}
					return wrapKitty(token);
				}

				if (token.startsWith("\x1b[")) {
					foreground = foregroundAfter(token, foreground);
					return token;
				}
				if (!token.startsWith(PLACEHOLDER)) return token;

				const id = placeholderImageId(token, foreground);
				const preview = id === undefined ? undefined : previewsById.get(id)?.deref();
				if (id === undefined || !preview || uploadedPreviews.get(id)?.deref() === preview) return token;

				// Upload only when a visible cell reaches the terminal, never during layout.
				// Cached/off-screen transcript rows can therefore upload when first scrolled in.
				uploadedPreviews.set(id, new WeakRef(preview));
				ownedImageIds.add(id);
				return preview.transmission + token;
			});

			originalWrite.call(this, output);
		};

		Image.prototype.render = render;
		ProcessTerminal.prototype.write = write;

		cleanup = () => {
			try {
				// Explicit IDs also delete virtual placements; delete-all-visible does not.
				if (lastTerminal && ownedImageIds.size) {
					const deletion = [...ownedImageIds].map((id) => wrapKitty(deleteKittyImage(id))).join("");
					originalWrite.call(lastTerminal, deletion);
				}
			} finally {
				if (Image.prototype.render === render) Image.prototype.render = originalRender;
				if (ProcessTerminal.prototype.write === write) ProcessTerminal.prototype.write = originalWrite;
				if (process.env.PI_IMAGE_PROTOCOL === "kitty") {
					if (previousProtocol === undefined) delete process.env.PI_IMAGE_PROTOCOL;
					else process.env.PI_IMAGE_PROTOCOL = previousProtocol;
				}
				resetCapabilitiesCache();
				previewsById.clear();
				uploadedPreviews.clear();
				ownedImageIds.clear();
				ui = undefined;
			}
		};

		ctx.ui.setWidget("tmux-images", (tui) => {
			ui = tui;

			// Startup skipped the cell-size query while images were auto-disabled.
			tui.terminal.write("\x1b[16t");
			// Rebuild tool rows that were restored before image support was enabled.
			tui.invalidate();
			tui.requestRender(true);
			return { render: () => [], invalidate() {} };
		});
	});

	pi.registerCommand("images-refresh", {
		description: "Re-upload visible inline images if the terminal evicted them",
		handler: async (_args, ctx) => {
			if (!cleanup) {
				ctx.ui.notify("Tmux image support is not active in this terminal.", "info");
				return;
			}

			uploadedPreviews.clear();
			ui?.requestRender(true);
		},
	});

	pi.on("session_shutdown", () => {
		const restore = cleanup;
		cleanup = undefined;
		restore?.();
	});
}
