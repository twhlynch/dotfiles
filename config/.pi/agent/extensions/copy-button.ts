import { AssistantMessageComponent, type ExtensionAPI, copyToClipboard } from "@earendil-works/pi-coding-agent";
import type { Component, Container } from "@earendil-works/pi-tui";
import { type AnchoredFloat, AnchoredFloatHost } from "./lib/anchored-float.js";

const COPY_ICON = " 󰆏 ";
const COPIED_ICON = "  ";
const COPIED_FLASH_MS = 1500;

type AssistantMessageInternals = {
	contentContainer: Container;
	outputPad: number;
	markdownSlots: Array<{ kind: "text" | "thinking"; markdown: Component }>;
};

export default function (pi: ExtensionAPI) {
	const host = new AnchoredFloatHost(pi, "copy-button-host");
	const floats = new WeakMap<Component, { float: AnchoredFloat; setText: (text: string) => void }>();
	const timers = new Set<ReturnType<typeof setTimeout>>();

	const createCopyFloat = (markdown: Component, initialText: string, padding: number) => {
		let text = initialText;
		let copied = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const float = host.anchor(markdown, {
			corner: "top-right",
			padding,
			render: ({ hovered, floatHovered }, theme) => {
				if (copied) return theme.fg("success", COPIED_ICON);
				if (!hovered) return undefined;
				return theme.fg(floatHovered ? "accent" : "muted", COPY_ICON);
			},
			onClick: () => {
				void copyToClipboard(text).catch(() => {});
				copied = true;
				if (timer) {
					clearTimeout(timer);
					timers.delete(timer);
				}
				const current = setTimeout(() => {
					copied = false;
					timers.delete(current);
					float.invalidate();
					host.requestRender();
				}, COPIED_FLASH_MS);
				timer = current;
				timers.add(current);
			},
		});

		return {
			float,
			setText: (next: string) => {
				text = next;
			},
		};
	};

	const originalUpdateContent = AssistantMessageComponent.prototype.updateContent;
	const wrappedUpdateContent: typeof originalUpdateContent = function (
		this: AssistantMessageComponent,
		message,
		isStreaming,
	) {
		originalUpdateContent.call(this, message, isStreaming);

		const self = this as unknown as AssistantMessageInternals;
		const texts = message.content
			.filter(
				(block): block is { type: "text"; text: string } => block.type === "text" && Boolean(block.text.trim()),
			)
			.map((block) => block.text.trim());
		const textSlots = self.markdownSlots.filter((slot) => slot.kind === "text");

		for (let i = 0; i < textSlots.length && i < texts.length; i++) {
			const markdown = textSlots[i].markdown;
			const childIndex = self.contentContainer.children.indexOf(markdown);
			if (childIndex < 0) continue;

			let entry = floats.get(markdown);
			if (!entry) {
				entry = createCopyFloat(markdown, texts[i], self.outputPad);
				floats.set(markdown, entry);
			} else {
				entry.setText(texts[i]);
				entry.float.update({ padding: self.outputPad });
			}
			self.contentContainer.children[childIndex] = entry.float;
		}
	};
	AssistantMessageComponent.prototype.updateContent = wrappedUpdateContent;

	pi.on("session_shutdown", () => {
		if (AssistantMessageComponent.prototype.updateContent === wrappedUpdateContent) {
			AssistantMessageComponent.prototype.updateContent = originalUpdateContent;
		}
		for (const timer of timers) clearTimeout(timer);
		timers.clear();
	});
}
