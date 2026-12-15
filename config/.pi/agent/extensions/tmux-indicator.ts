import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const sh = promisify(execFile);

export default function (pi: ExtensionAPI) {
	const IDLE = "";
	const SPINNER = "";
	const ASK = "";
	const ERROR = "";

	const pane = process.env.TMUX_PANE;

	let lastState = "";
	let chain = Promise.resolve();
	let sawError = false;
	let pendingPrompts = 0;
	let sandboxAttention = false;
	let stopped = false;
	let restoreUI = () => {};

	const clearOnExit = () => {
		if (!pane) return;
		try {
			execFileSync("tmux", ["set", "-w", "-t", pane, "-u", "@agent_state"], {
				timeout: 1000,
				stdio: "ignore",
			});
		} catch {
			// tmux gone
		}
	};

	const setState = (state: string) => {
		if (stopped && state) return chain;
		if (state && state === lastState) return chain;
		lastState = state;

		chain = chain.then(async () => {
			if (!pane || (stopped && state)) return;

			try {
				if (state) {
					await sh("tmux", ["set", "-w", "-t", pane, "@agent_state", state], { timeout: 1000 });
				} else {
					await sh("tmux", ["set", "-w", "-t", pane, "-u", "@agent_state"], { timeout: 1000 });
				}
			} catch {
				// tmux gone
			}
		});

		return chain;
	};

	const updateState = (ctx: ExtensionContext) => {
		if (stopped) return chain;
		return setState(
			pendingPrompts > 0 || sandboxAttention ? ASK : !ctx.isIdle() ? SPINNER : sawError ? ERROR : IDLE,
		);
	};

	const trackPrompt = async <T>(ctx: ExtensionContext, run: () => Promise<T>): Promise<T> => {
		if (stopped) return run();
		pendingPrompts++;
		void updateState(ctx);
		try {
			return await run();
		} finally {
			pendingPrompts--;
			sandboxAttention = false;
			void updateState(ctx);
		}
	};

	const watchPrompts = (ctx: ExtensionContext) => {
		const ui = ctx.ui;
		const original = {
			select: ui.select,
			confirm: ui.confirm,
			input: ui.input,
			editor: ui.editor,
			custom: ui.custom,
		};

		// Pi's ui_prompt events count persistent overlays as prompts and hide nested
		// dialogs behind them. Track calls instead, so passive panels never block.
		const wrapped: typeof original = {
			select: (...args) => trackPrompt(ctx, () => original.select(...args)),
			confirm: (...args) => trackPrompt(ctx, () => original.confirm(...args)),
			input: (...args) => trackPrompt(ctx, () => original.input(...args)),
			editor: (...args) => trackPrompt(ctx, () => original.editor(...args)),
			custom: (factory, options) => {
				const layout =
					typeof options?.overlayOptions === "function" ? options.overlayOptions() : options?.overlayOptions;
				if (options?.overlay && layout?.nonCapturing && !options.blocked) {
					return original.custom(factory, options);
				}
				return trackPrompt(ctx, () => original.custom(factory, options));
			},
		};

		const target: typeof original = ui;
		const install = <K extends keyof typeof original>(key: K) => {
			target[key] = wrapped[key];
			return () => {
				if (target[key] === wrapped[key]) target[key] = original[key];
			};
		};
		const restore = (["select", "confirm", "input", "editor", "custom"] as const).map(install);
		return () => restore.forEach((undo) => undo());
	};

	pi.on("session_start", (_event, ctx) => {
		process.once("exit", clearOnExit);
		restoreUI = watchPrompts(ctx);
		void updateState(ctx);
	});

	pi.on("agent_start", () => {
		sawError = false;
		void setState(pendingPrompts > 0 || sandboxAttention ? ASK : SPINNER);
	});

	pi.on("agent_end", (event) => {
		sawError =
			event.messages?.some((message) => {
				return message.role === "assistant" && message.stopReason === "error";
			}) ?? false;
	});

	pi.on("agent_settled", (_event, ctx) => {
		sandboxAttention = false;
		void updateState(ctx);
	});

	const unsubscribeAttention = pi.events.on("request-attention", (event) => {
		if (typeof event !== "object" || event === null || !("message" in event)) return;
		if (event.message !== "Sandbox permission required") return;
		sandboxAttention = true;
		void setState(ASK);
	});

	pi.on("tool_execution_end", (_event, ctx) => {
		if (!sandboxAttention) return;
		sandboxAttention = false;
		void updateState(ctx);
	});

	pi.on("session_shutdown", async () => {
		stopped = true;
		unsubscribeAttention();
		restoreUI();
		sandboxAttention = false;
		await setState("");
		process.removeListener("exit", clearOnExit);
	});
}
