import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { DirectMethod, DirectToolArguments, JsonObject, JsonValue } from "./tools.ts";

/** Compatibility only: cua.computer is the official retained Sky service, including its native policy. */
export function buildCuaReplCall(method: DirectMethod, args: DirectToolArguments) {
	const marker = `computer-use-result:${randomUUID()}:`;
	const officialArgs = { ...args };
	// The old MCP surface used string indices; the official JS API requires numbers.
	const stringIndex = z.string().regex(/^\d+$/).safeParse(officialArgs.element_index);
	if (stringIndex.success) officialArgs.element_index = Number(stringIndex.data);
	if (method === "select_text" && officialArgs.selection_type === undefined && officialArgs.selection !== undefined) {
		officialArgs.selection_type = officialArgs.selection;
	}
	return {
		marker,
		arguments: {
			title: `Computer Use: ${method}`,
			timeout_ms: 120_000,
			code: `await (async () => {
	const value = await cua.computer[${JSON.stringify(method)}](${JSON.stringify(officialArgs)});
	if (${JSON.stringify(method)} === "get_app_state" && value.screenshot?.url) {
		await nodeRepl.emitImage(value.screenshot.url);
	}
	nodeRepl.write(${JSON.stringify(marker)} + JSON.stringify({ value: value ?? null }));
})();`,
		},
	};
}

const frameSchema = z.object({ value: z.json() });
interface CuaReplResult {
	content: JsonObject[];
	structuredContent?: JsonValue;
	isError?: boolean;
}

export function decodeCuaReplResult(
	method: DirectMethod,
	marker: string,
	result: CuaReplResult,
): CuaReplResult {
	if (result.isError) return result;
	const text = result.content.filter((block) => block.type === "text").map((block) => String(block.text ?? "")).join("\n");
	const start = text.indexOf(marker);
	if (start < 0) throw new Error("Official cua_repl did not return the Computer Use result frame");
	const frame = frameSchema.parse(JSON.parse(text.slice(start + marker.length).split("\n")[0]));
	const value = frame.value;
	if (method === "get_app_state") {
		const state = z.object({ text: z.string() }).parse(value);
		return { content: [{ type: "text", text: state.text }, ...result.content.filter((block) => block.type === "image")], isError: false };
	}
	// Preserve the public text inventory contract; the official app array is also available as structuredContent.
	if (method === "list_apps") {
		const inventory = z.string().safeParse(value);
		return { content: [{ type: "text", text: inventory.success ? inventory.data : JSON.stringify(value, null, 2) }], structuredContent: { apps: value }, isError: false };
	}
	const stringValue = z.string().safeParse(value);
	return { content: value === null ? [] : [{ type: "text", text: stringValue.success ? stringValue.data : JSON.stringify(value) }], isError: false };
}
