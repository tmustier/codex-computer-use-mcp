import assert from "node:assert/strict";
import vm from "node:vm";
import test from "node:test";
import { buildCuaReplCall, decodeCuaReplResult } from "../src/cua-repl.ts";
import { buildDirectAppServerArgs } from "../src/direct-broker.ts";
import { COMPUTER_USE_METHODS, validateDirectArguments, type DirectMethod, type JsonObject, type JsonValue } from "../src/tools.ts";

const selector = "/Applications/Notes — Beta.app";
const inputs = {
	list_apps: { futureOption: true },
	get_app_state: { app: selector, disableDiff: true, futureOption: true },
	click: { app: selector, element_index: "7", click_count: 2, mouse_button: "right", futureOption: true },
	perform_secondary_action: { app: selector, element_index: 7, action: "AXShowMenu", futureOption: true },
	set_value: { app: selector, element_index: "7", value: "new value", futureOption: true },
	select_text: { app: selector, element_index: 7, text: "target", prefix: "before", suffix: "after", selection: "cursor_after", futureOption: true },
	scroll: { app: selector, element_index: "7", direction: "down", pages: 0.5, futureOption: true },
	drag: { app: selector, from_x: 1, from_y: 2, to_x: 3, to_y: 4, futureOption: true },
	press_key: { app: selector, key: "super+a", futureOption: true },
	type_text: { app: selector, text: "literal\ntext", futureOption: true },
} satisfies Record<DirectMethod, JsonObject>;

async function runCall(method: DirectMethod, args: JsonObject, value: JsonValue) {
	const call = buildCuaReplCall(method, validateDirectArguments(method, args));
	const content: JsonObject[] = [];
	let received: JsonObject | undefined;
	await vm.runInNewContext(`(async () => { ${call.arguments.code} })()`, {
		cua: { computer: { [method]: async (input: JsonObject) => { received = input; return value; } } },
		nodeRepl: {
			write: (text: string) => content.push({ type: "text", text }),
			emitImage: async (url: string) => content.push({ type: "image", data: url.split(",")[1], mimeType: "image/png" }),
		},
	});
	return { call, received, decoded: decodeCuaReplResult(method, call.marker, { content }) };
}

for (const method of COMPUTER_USE_METHODS) {
	test(`cua_repl maps ${method} to the official computer service without dropping selectors or extra arguments`, async () => {
		const value = method === "get_app_state" ? { text: "full AX\nsecond line", screenshot: null } : method === "list_apps" ? [{ id: "example.Notes", displayName: "Notes" }] : null;
		const { received, call, decoded } = await runCall(method, inputs[method], value);
		const expected = validateDirectArguments(method, inputs[method]);
		if (expected.element_index !== undefined) expected.element_index = 7;
		if (method === "select_text") expected.selection_type = "cursor_after";
		assert.deepEqual(JSON.parse(JSON.stringify(received)), expected);
		assert.doesNotMatch(call.arguments.code, /turn_id|session_id|model|sleep|setTimeout/);
		assert.equal(decoded.isError, false);
		if (method === "get_app_state") assert.equal(decoded.content[0].text, "full AX\nsecond line");
		if (method === "list_apps") assert.deepEqual(decoded.structuredContent, { apps: value });
	});
}

test("cua_repl decodes screenshot bytes without leaking internal frames or screenshot URLs", async () => {
	const { decoded } = await runCall("get_app_state", inputs.get_app_state, { text: "AX state", screenshot: { url: "data:image/png;base64,aW1hZ2U=" } });
	assert.deepEqual(decoded.content, [{ type: "text", text: "AX state" }, { type: "image", data: "aW1hZ2U=", mimeType: "image/png" }]);
});

test("cua_repl preserves native errors and partial image observations", () => {
	const result = { isError: true, content: [{ type: "image", data: "image", mimeType: "image/png" }, { type: "text", text: "Native organization policy denial" }] };
	assert.equal(decodeCuaReplResult("get_app_state", "missing marker", result), result);
	assert.throws(() => decodeCuaReplResult("click", "missing marker", { content: [] }), /did not return/);
});

test("cua_repl preserves explicit selection_type instead of overriding additional arguments", async () => {
	const { received } = await runCall("select_text", { ...inputs.select_text, selection_type: "cursor_before" }, null);
	assert.equal(received?.selection_type, "cursor_before");
});

test("app-server launches the official cua_repl runtime with a private cwd and trusted official services", () => {
	const args = buildDirectAppServerArgs("/private/work", "/official/Codex Computer Use.app/Contents/SharedSupport/SkyComputerUseClient.app/Contents/MacOS/SkyComputerUseClient", "/official/cua_node");
	const table = args.find((arg) => arg.startsWith("mcp_servers=")) ?? "";
	assert.match(table, /command = "\/official\/cua_node\/bin\/node"/);
	assert.match(table, /@oai\/cua-repl\/bin\/cua-repl\.mjs/);
	assert.match(table, /"CUA_REPL_ENABLED_SURFACES" = "computer"/);
	assert.match(table, /"NODE_REPL_TRUSTED_CODE_PATHS" = "\/official\/cua_node\/lib\/node_modules"/);
	assert.match(table, /"SKY_CUA_SERVICE_PATH" = "\/official\/Codex Computer Use\.app"/);
	assert.match(table, /cwd = "\/private\/work"/);
	assert.doesNotMatch(table, /args = \["mcp"\]/);
});
