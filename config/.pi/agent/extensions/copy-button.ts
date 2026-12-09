import { AssistantMessageComponent, type ExtensionAPI, copyToClipboard } from "@earendil-works/pi-coding-agent";
import { type Component, type Container, Marked, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { type AnchoredFloat, AnchoredFloatHost } from "./lib/anchored-float.js";

const COPY_ICON = " 󰆏 ";
const COPIED_ICON = "  ";
const COPIED_FLASH_MS = 1500;
const COPY_ICON_WIDTH = visibleWidth(COPY_ICON);
const parser = new Marked();

type CopyFloat = { float: AnchoredFloat; setText: (text: string) => void };
type BlockRows = { start: number; end: number };
type CodeBlockCopy = {
	language: string;
	copy: CopyFloat;
	bounds?: BlockRows & { padding: number };
};

function findBlockRows(lines: readonly string[], language: string, from: number): BlockRows {
	let start = -1;
	let column = -1;

	for (let row = from; row < lines.length; row++) {
		// Pi uses backtick borders for every code block, including those in lists/quotes.
		const fence = stripTerminalSequences(lines[row])
			.trimEnd()
			.match(/^([\s│┃>•\d.)*+-]*)```(.*)$/);
		if (!fence) continue;

		const [, prefix, label] = fence;
		if (start < 0 && label === language) {
			start = row;
			column = prefix.length;
		} else if (start >= 0 && label === "" && prefix.length === column) {
			// Backticks inside the code are indented farther than the closing border.
			return { start, end: row + 1 };
		}
	}

	// Hide the button if the borders cannot be located, e.g. at a very narrow width.
	return { start: -1, end: -1 };
}

// Isolate access to Pi's private Markdown slots used by the message wrapper.
type AssistantMessageInternals = {
	contentContainer: Container;
	outputPad: number;
	markdownSlots: Array<{ kind: "text" | "thinking"; markdown: Component }>;
};

export default function (pi: ExtensionAPI) {
	const host = new AnchoredFloatHost(pi, "copy-button-host");
	const floats = new WeakMap<Component, CopyFloat>();
	const timers = new Set<ReturnType<typeof setTimeout>>();

	const createCopyFloat = (
		child: Component,
		initialText: string,
		padding: number,
		extraHover?: () => boolean,
	): CopyFloat => {
		let text = initialText;
		let copied = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const float = host.anchor(child, {
			corner: "top-right",
			padding,
			render: ({ hovered, floatHovered }, theme) => {
				if (copied) return theme.fg("success", COPIED_ICON);
				if (!hovered && !extraHover?.()) return undefined;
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
					timer = undefined;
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

	const createMessageFloat = (markdown: Component, initialText: string, padding: number): CopyFloat => {
		let blocks: CodeBlockCopy[] = [];
		let codeLayers = markdown;
		let source: string | undefined;
		let lastRenderedLines: readonly string[] | undefined;

		const content: Component = {
			render(width) {
				const lines = markdown.render(width);
				if (lines !== lastRenderedLines) {
					lastRenderedLines = lines;
					let cursor = 0;

					for (const block of blocks) {
						const rows = findBlockRows(lines, block.language, cursor);
						if (rows.end >= 0) cursor = rows.end;

						// Leave room for message copy when the first block starts on the same row.
						const inset = padding + (rows.start === 0 ? COPY_ICON_WIDTH : 0);
						const previous = block.bounds;
						if (previous?.start === rows.start && previous.end === rows.end && previous.padding === inset)
							continue;

						block.bounds = { ...rows, padding: inset };
						block.copy.float.update({ rowOffset: rows.start, hoverRows: rows, padding: inset });
					}
				}

				return codeLayers.render(width);
			},
			handleMouse: (event) => codeLayers.handleMouse?.(event),
			invalidate: () => {
				lastRenderedLines = undefined;
				markdown.invalidate();
			},
		};

		const message = createCopyFloat(content, initialText, padding, () =>
			blocks.some((block) => block.copy.float.isHovered),
		);
		const setText = (text: string) => {
			message.setText(text);
			if (text === source) return;

			source = text;
			lastRenderedLines = undefined;
			codeLayers = markdown;
			const next: CodeBlockCopy[] = [];

			// Copy source text, not rendered lines: wrapping/highlighting changes whitespace.
			parser.walkTokens(parser.lexer(text), (token) => {
				if (token.type !== "code") return;
				const previous = blocks[next.length];

				// Reuse the same float chain so streaming updates preserve hover/copy feedback.
				const copy =
					previous?.copy.float.child === codeLayers
						? previous.copy
						: createCopyFloat(codeLayers, token.text, padding);
				copy.setText(token.text);
				next.push({ language: token.lang ?? "", copy });
				codeLayers = copy.float;
			});
			blocks = next;
		};

		setText(initialText);
		return { float: message.float, setText };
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
				entry = createMessageFloat(markdown, texts[i], self.outputPad);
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
