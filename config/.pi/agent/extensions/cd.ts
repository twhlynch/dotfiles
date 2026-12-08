import { existsSync, realpathSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { type ExtensionAPI, SessionManager } from "@earendil-works/pi-coding-agent";

function expandPath(input: string, cwd: string) {
	if (!input || input === "~") return homedir();
	if (input.startsWith("~/")) return join(homedir(), input.slice(2));
	return resolve(cwd, input);
}

export default function (pi: ExtensionAPI) {
	pi.registerCommand("cd", {
		description: "Fork the current session into another directory",
		handler: async (args, ctx) => {
			if (!ctx.isIdle()) {
				ctx.ui.notify("Wait for the current response to finish before changing directory.", "warning");
				return;
			}

			const target = expandPath(args.trim(), ctx.cwd);
			let targetDir: string;
			try {
				if (!statSync(target).isDirectory()) {
					ctx.ui.notify(`Not a directory: ${target}`, "error");
					return;
				}
				targetDir = realpathSync(target);
			} catch {
				ctx.ui.notify(`Directory not found: ${target}`, "error");
				return;
			}

			const sourceFile = ctx.sessionManager.getSessionFile();
			if (!sourceFile || !existsSync(sourceFile)) {
				ctx.ui.notify("Current session has no saved history yet.", "warning");
				return;
			}

			const sessionFile = SessionManager.forkFrom(sourceFile, targetDir).getSessionFile();
			if (!sessionFile) {
				ctx.ui.notify("Could not create forked session file.", "error");
				return;
			}

			const result = await ctx.switchSession(sessionFile);
			if (result.cancelled) {
				try {
					unlinkSync(sessionFile);
				} catch {}
			}
		},
	});
}
