import assert from "node:assert/strict";
import childProcess, { type SpawnOptions } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createOfficialDirectToolSession } from "../src/direct-broker.ts";
import { getDirectStatus } from "../src/direct-service.ts";

test("the nested Computer Use server receives only the verified Codex path", async (t) => {
	const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "cu-nested-codex.")));
	const previous = process.env.CODEX_CLI_PATH;
	try {
		const codex = path.join(root, 'Official Codex "binary"');
		const alias = path.join(root, "configured-codex");
		const app = path.join(root, "Codex Computer Use.app");
		const client = path.join(app, "Contents/SharedSupport/SkyComputerUseClient.app/Contents/MacOS/SkyComputerUseClient");
		await mkdir(path.dirname(client), { recursive: true });
		await writeFile(client, "signed fixture\n");
		await writeFile(codex, "signed fixture\n");
		await symlink(codex, alias);
		const configPath = path.join(root, "config.json");
		await writeFile(configPath, JSON.stringify({ codexPath: alias, computerUseAppPath: app }));
		process.env.CODEX_CLI_PATH = "/ambient/unverified/codex";

		t.mock.method(childProcess, "spawnSync", (command: string, args: string[]) => {
			if (command === "/usr/bin/codesign") {
				return { status: 0, stdout: "", stderr: args[0] === "--verify" ? "" : "TeamIdentifier=2DC432GLL2\n" };
			}
			if (command === codex && args[0] === "--version") return { status: 0, stdout: "codex-cli 1.0.0\n", stderr: "" };
			if (command === "/usr/bin/plutil") return { status: 0, stdout: "fixture-build\n", stderr: "" };
			throw new Error(`Unexpected verification command: ${command}`);
		});
		t.mock.method(childProcess, "spawn", (command: string, args: readonly string[], options: SpawnOptions) => {
			assert.equal(command, codex);
			const table = args.find((arg) => arg.startsWith("mcp_servers="));
			assert.ok(table?.includes(`env = { CODEX_CLI_PATH = ${JSON.stringify(codex)} }`));
			assert.ok(table?.includes(`command = ${JSON.stringify(client)}`));
			assert.ok(table?.includes(`cwd = ${JSON.stringify(options.cwd)}`));
			assert.equal(options.env?.CODEX_CLI_PATH, undefined);
			assert.equal(options.env?.PATH, "/usr/bin:/bin:/usr/sbin:/sbin");
			const serialized = args.join(" ");
			assert.match(serialized, /model_provider="direct_disabled"/);
			assert.match(serialized, /127\.0\.0\.1:9\/v1/);
			assert.match(serialized, /supports_websockets = false/);
			assert.match(serialized, /features\.plugins=false/);
			assert.match(serialized, /features\.remote_control=false/);
			assert.match(serialized, /app-server --stdio$/);
			assert.doesNotMatch(serialized, /\bexec\b/);
			throw new Error("captured app-server spawn");
		});
		syncBuiltinESMExports();

		await assert.rejects(createOfficialDirectToolSession({ configPath }), /captured app-server spawn/);
		assert.equal(getDirectStatus(root).codexPath, codex);
	} finally {
		t.mock.restoreAll();
		syncBuiltinESMExports();
		if (previous === undefined) delete process.env.CODEX_CLI_PATH;
		else process.env.CODEX_CLI_PATH = previous;
		await rm(root, { recursive: true, force: true });
	}
});
