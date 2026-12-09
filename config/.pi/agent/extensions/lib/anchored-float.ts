import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import {
	type Component,
	type TUI,
	type TuiMouseEvent,
	compositeTuiLine,
	isViewportTUI,
	visibleWidth,
} from "@earendil-works/pi-tui";

const ENABLE_ALL_MOTION = "\x1b[?1003h";
const DISABLE_ALL_MOTION = "\x1b[?1003l";

type RawMouseEvent = {
	button: number;
	x: number;
	y: number;
	release: boolean;
};

type MouseHost = TUI & {
	handleMouseEvent?: (raw: RawMouseEvent) => void;
};

export type FloatCorner = "top-right" | "top-left" | "bottom-right" | "bottom-left";

export type FloatState = {
	hovered: boolean;
	floatHovered: boolean;
};

export type AnchoredFloatOptions = {
	corner?: FloatCorner;
	padding?: number;
	/** Vertical offset from the selected corner, in rendered rows. */
	rowOffset?: number;
	/** Limit interaction to child rows [start, end), e.g. one code block. */
	hoverRows?: { start: number; end: number };
	/** Return the styled badge to float, or undefined to hide it. */
	render: (state: FloatState, theme: Theme) => string | undefined;
	/** Called on left-click over the float. Return false to skip rerendering. */
	onClick?: () => boolean | void;
};

export class AnchoredFloat implements Component {
	private hovered = false;
	private floatHovered = false;
	private cache: { source: readonly string[]; width: number; badge: string; lines: string[] } | undefined;

	constructor(
		readonly child: Component,
		private options: AnchoredFloatOptions,
		private readonly host: AnchoredFloatHost,
	) {}

	get isHovered() {
		return this.hovered;
	}

	update(options: Partial<AnchoredFloatOptions>) {
		this.options = { ...this.options, ...options };
		this.cache = undefined;
	}

	setHover(hovered: boolean, floatHovered: boolean) {
		if (this.hovered === hovered && this.floatHovered === floatHovered) return false;
		this.hovered = hovered;
		this.floatHovered = floatHovered;
		this.cache = undefined;
		return true;
	}

	invalidate() {
		this.cache = undefined;
		this.child.invalidate();
	}

	private getBadge(hovered = this.hovered) {
		const theme = this.host.theme;
		return theme ? this.options.render({ hovered, floatHovered: this.floatHovered }, theme) : undefined;
	}

	private placement(width: number, height: number, badgeWidth: number) {
		const corner = this.options.corner ?? "top-right";
		const margin = Math.min(this.options.padding ?? 0, Math.max(0, Math.floor((width - 1) / 2)));
		const row = (corner.startsWith("bottom") ? height - 1 : 0) + (this.options.rowOffset ?? 0);
		const col = corner.endsWith("left") ? margin : width - margin - badgeWidth;
		if (row < 0 || row >= height || col < margin || col + badgeWidth > width - margin) return undefined;
		return { row, col };
	}

	private isOverFloat(event: TuiMouseEvent, assumeHovered = false) {
		const badge = this.getBadge(assumeHovered || this.hovered);
		if (!badge) return false;
		const badgeWidth = visibleWidth(badge);
		const pos = badgeWidth > 0 ? this.placement(event.width, event.height, badgeWidth) : undefined;
		return pos !== undefined && event.y === pos.row && event.x >= pos.col && event.x < pos.col + badgeWidth;
	}

	render(width: number) {
		const lines = this.child.render(width);
		if (lines.length === 0) return lines;

		const badge = this.getBadge();
		if (!badge) return lines;

		const badgeWidth = visibleWidth(badge);
		const pos = badgeWidth > 0 ? this.placement(width, lines.length, badgeWidth) : undefined;
		if (!pos) return lines;

		if (this.cache?.source === lines && this.cache.width === width && this.cache.badge === badge) {
			return this.cache.lines;
		}

		const composited = [...lines];
		composited[pos.row] = compositeTuiLine(composited[pos.row], badge, pos.col, badgeWidth, width);
		this.cache = { source: lines, width, badge, lines: composited };
		return composited;
	}

	handleMouse(event: TuiMouseEvent) {
		const rows = this.options.hoverRows;
		if (rows && (event.y < rows.start || event.y >= rows.end)) return this.child.handleMouse?.(event);

		// Nested floats handle their own regions, except where this badge overlaps.
		const overFloat = this.isOverFloat(event, true);
		if (!overFloat) {
			const childResult = this.child.handleMouse?.(event);
			if (childResult) return childResult;
		}

		if (event.type === "move") {
			// Keep ownership even when hover is unchanged, so an enclosing float
			// cannot steal it while the pointer moves within this child.
			return { handled: true, render: this.host.markHovered(this, overFloat) };
		}
		if (event.button !== "left" || !this.options.onClick || !this.isOverFloat(event)) return undefined;

		if (event.type === "press") return { handled: true, render: false };
		if (event.type === "click") {
			this.cache = undefined;
			return { handled: true, render: this.options.onClick() !== false };
		}

		return undefined;
	}
}

/** Manages hover/leave tracking and mouse motion for anchored floats in a Pi session. */
export class AnchoredFloatHost {
	private tui: MouseHost | undefined;
	private activeTheme: Theme | undefined;
	private hovered: AnchoredFloat | undefined;
	private hoverHit = false;
	private enabledAllMotion = false;
	private restoreMouseHost: (() => void) | undefined;

	constructor(pi: ExtensionAPI, id = "anchored-float-host") {
		pi.on("session_start", (_event, ctx) => {
			if (ctx.mode !== "tui") return;
			this.activeTheme = ctx.ui.theme;

			ctx.ui.setWidget(id, (tui, theme) => {
				this.activeTheme = theme;
				this.attach(tui as MouseHost);
				return {
					render: () => [],
					invalidate: () => {
						this.activeTheme = ctx.ui.theme;
					},
				};
			});
		});

		pi.on("session_shutdown", () => this.dispose());
	}

	get theme() {
		return this.activeTheme;
	}

	requestRender() {
		this.tui?.requestRender();
	}

	anchor(child: Component, options: AnchoredFloatOptions) {
		return new AnchoredFloat(child, options, this);
	}

	markHovered(target: AnchoredFloat, onFloat: boolean) {
		this.hoverHit = true;
		const previous = this.hovered;
		const previousChanged = previous !== undefined && previous !== target && previous.setHover(false, false);
		this.hovered = target;
		return target.setHover(true, onFloat) || previousChanged;
	}

	private clearHover() {
		if (!this.hovered) return false;
		this.hovered.setHover(false, false);
		this.hovered = undefined;
		return true;
	}

	private attach(host: MouseHost) {
		if (this.tui === host) return;
		this.restoreMouseHost?.();
		this.tui = host;

		if (typeof host.handleMouseEvent === "function") {
			const original = host.handleMouseEvent;
			const wrapped = (raw: RawMouseEvent) => {
				this.hoverHit = false;
				original.call(host, raw);
				const isPointerMove = !raw.release && (raw.button & 32) !== 0 && (raw.button & 3) === 3;
				if (isPointerMove && !this.hoverHit && this.clearHover()) host.requestRender();
			};
			host.handleMouseEvent = wrapped;
			this.restoreMouseHost = () => {
				if (host.handleMouseEvent === wrapped) host.handleMouseEvent = original;
			};
		}

		// Pi disables all-motion tracking inside tmux; enable it so hover move events arrive.
		if (isViewportTUI(host) && process.stdout.isTTY && !this.enabledAllMotion) {
			process.stdout.write(ENABLE_ALL_MOTION);
			this.enabledAllMotion = true;
		}
	}

	private dispose() {
		this.restoreMouseHost?.();
		this.restoreMouseHost = undefined;
		this.clearHover();
		if (this.enabledAllMotion && process.stdout.isTTY) {
			process.stdout.write(DISABLE_ALL_MOTION);
			this.enabledAllMotion = false;
		}
		this.tui = undefined;
		this.activeTheme = undefined;
	}
}
