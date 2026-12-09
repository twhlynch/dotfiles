import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Loader } from "@earendil-works/pi-tui";

type WorkingLoader = Loader & { kind?: string };
type LoaderInternals = { getRenderedIndicator(this: WorkingLoader): string };

function formatElapsed(milliseconds: number) {
	const totalSeconds = Math.floor(milliseconds / 1000);
	const seconds = String(totalSeconds % 60).padStart(2, "0");
	const minutes = Math.floor(totalSeconds / 60);
	if (minutes < 60) return `${minutes}:${seconds}`;
	return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${seconds}`;
}

export default function (pi: ExtensionAPI) {
	let submittedAt: number | undefined;
	let startedAt: number | undefined;
	let context: ExtensionContext | undefined;

	// Reuse the native spinner and its animation tick; only append elapsed text.
	const prototype = Loader.prototype as unknown as LoaderInternals;
	const originalIndicator = prototype.getRenderedIndicator;
	const renderIndicator: LoaderInternals["getRenderedIndicator"] = function () {
		const spinner = originalIndicator.call(this);
		if (this.kind !== "working" || !spinner || !context || startedAt === undefined) return spinner;

		const elapsed = formatElapsed(performance.now() - startedAt);
		return `${spinner} ${context.ui.theme.fg("dim", elapsed)}`;
	};
	prototype.getRenderedIndicator = renderIndicator;

	const start = (ctx: ExtensionContext, since?: number) => {
		if (ctx.mode !== "tui" || startedAt !== undefined) return;
		context = ctx;
		startedAt = since ?? performance.now();
	};

	const stop = () => {
		submittedAt = undefined;
		startedAt = undefined;
		context = undefined;
	};

	pi.on("input", (_event, ctx) => {
		if (ctx.mode === "tui" && ctx.isIdle()) submittedAt = performance.now();
	});

	pi.on("before_agent_start", (event, ctx) => {
		start(ctx, event.messageType === "user" ? submittedAt : undefined);
		submittedAt = undefined;
	});

	pi.on("agent_start", (_event, ctx) => start(ctx));

	// agent_end also fires between retries and continuations, before the request is finished.
	pi.on("agent_settled", stop);
	pi.on("session_shutdown", () => {
		stop();
		if (prototype.getRenderedIndicator === renderIndicator) {
			prototype.getRenderedIndicator = originalIndicator;
		}
	});
}
