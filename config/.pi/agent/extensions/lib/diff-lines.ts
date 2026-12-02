import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

export interface DiffLine {
	text: string;
	// Undefined means no fill was requested; an empty string means the default background.
	fill: string | undefined;
}

function updateBackground(background: string, parameters: string) {
	const codes = parameters === "" ? [0] : parameters.split(";").map(Number);
	for (let index = 0; index < codes.length; index++) {
		const code = codes[index];
		if (code === 0 || code === 49) {
			background = "";
		} else if (code === 38 || code === 48) {
			const length = codes[index + 1] === 2 ? 5 : 3;
			if (code === 48) background = `\x1b[${codes.slice(index, index + length).join(";")}m`;
			index += length - 1;
		} else if ((code >= 40 && code <= 47) || (code >= 100 && code <= 107)) {
			background = `\x1b[${code}m`;
		}
	}
	return background;
}

/** Keep erase-to-EOL as metadata instead of exposing it to Pi's terminal. */
export function parseDiffLines(output: string) {
	let background = "";
	return output.split(/\r?\n/).map((line) => {
		const prefix = background;
		let fill: string | undefined;
		const text = line.replace(/\x1b\[([\d;]*)([mK])/g, (escape, parameters: string, instruction: string) => {
			if (instruction === "m") {
				background = updateBackground(background, parameters);
				return escape;
			}
			if (parameters === "" || parameters === "0") fill = background;
			return "";
		});
		return { text: prefix + text, fill };
	});
}

/** Use the last painted cell, not any reset or color change after it. */
function lastCellBackground(line: string) {
	let background = "";
	let painted = "";
	let offset = 0;
	for (const match of line.matchAll(/\x1b\[([\d;]*)m/g)) {
		if (visibleWidth(line.slice(offset, match.index)) > 0) painted = background;
		background = updateBackground(background, match[1]);
		offset = match.index + match[0].length;
	}
	return visibleWidth(line.slice(offset)) > 0 ? background : painted;
}

export function diffLayout(width: number, padding: number) {
	const margin = Math.min(padding, Math.max(0, Math.floor((width - 1) / 2)));
	return { contentWidth: Math.max(1, width - margin * 2), gutter: " ".repeat(margin) };
}

/** Fill only opted-in rows, after wrapping and inside the outer gutters. */
export function wrapDiff(lines: DiffLine[], width: number, padding: number) {
	const { contentWidth, gutter } = diffLayout(width, padding);
	return lines.flatMap((line) => {
		const wrapped = wrapTextWithAnsi(line.text, contentWidth);
		return wrapped.map((row, index) => {
			const content = truncateToWidth(row, contentWidth, "");
			let background = line.fill ?? "";
			if (line.fill !== undefined && index < wrapped.length - 1) {
				background = lastCellBackground(content);
			}
			const fill = " ".repeat(Math.max(0, contentWidth - visibleWidth(content)));
			return `${gutter}${content}\x1b[0m${background}${fill}\x1b[0m${gutter}`;
		});
	});
}
