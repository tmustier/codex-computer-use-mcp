# Official cua_repl migration validation

## Status

The execution transport passed the checks below on 30 September 2026. Native live-preview parity is not accepted. This branch is not a production rollout of the preview experiment.

## Execution path

Pi remains the planner. The adapter starts the verified OpenAI app-server, which hosts the shipped `@oai/cua-repl` runtime. Its retained `js` tool calls `cua.computer` through the official trusted Sky service. No native model turn is requested. The existing `sky` interface exposes the same 10 methods to Pi.

The tested local Pi project declared this worktree as its package. Personal Pi package settings were not replaced. The test used the ordinary installed Pi CLI and its normal resources, with provider `openai`, model `gpt-6.1-sol` and medium thinking. Other tools remained available.

## Real model tests

The complete prompts and event streams are retained in the task evidence directory, `computer-use-ux-2026-09-30`, beside the worktree.

### Calculator

Prompt: inspect the owned Calculator window, use numeric accessibility indices to batch `17 × 23 + 59`, emit the resulting screenshot, and verify that the result survives another invocation through `store`.

Observed: four successful `computer_use` calls. Independent native Accessibility inspection confirmed expression `17 × 23 + 59` and result `450`. The final screenshot was retained. This tests planning, actual UI dispatch, numeric indices, batching, screenshots and persistent explicit state—not just direct API dispatch.

Evidence: `pi-e2e-work/calculator-prompt.md`, `pi-e2e-calculator.jsonl`, `pi-e2e-calculator-final.jpg`.

### All 10 methods

Prompt: operate only the newly created TextEdit document `pi-cua-owned-controls.txt`, exercise each method successfully, then replace its contents with `Pi CUA controls verified`.

Observed: six successful `computer_use` calls. The tool's `completedCalls` confirmed all 10 methods. The model used an advertised `Scroll Down` secondary action, set and selected text, verified typed replacement, scrolled, dragged to select text, and collapsed that selection with a key press. Numeric indices worked.

Independent verification traversed only the matching owned document's editable areas and confirmed the exact final text. Visual review of the returned screenshot confirmed the same result and document title.

Evidence: `pi-e2e-work/controls-prompt.md`, `pi-e2e-controls.jsonl`, `pi-e2e-controls-independent.json`, `pi-e2e-controls-final.jpg`.

Foreground preservation was not independently instrumented across these runs. No claim is made that this requirement has been fully verified.

### Built-in codemode

A third real model prompt called Pi's built-in `codemode`, which called the staged `computer_use` tool to inspect only the owned document. Two successful nested calls verified its title and contents; the second requested a full tree with `disableDiff: true`. No screenshot or UI mutation was requested.

Codemode's own timing records measured 3,159.61 ms for the first nested call and 290.97 ms for the retained-session call. These are tool-call durations, not model turnaround or a controlled before/after benchmark. They do not support a general speedup claim.

Evidence: `pi-e2e-work/codemode-prompt.md` and `pi-e2e-codemode.jsonl`.

## Repository checks

Parent reran:

- `npm run check`
- `npm run check:pi`
- `npm test`: 79 passed, 1 opt-in live test skipped, 0 failures
- `npm run build`

The separate opt-in signed broker inventory test also passed earlier in parent verification. It observed no native model turn. Unit tests cover argument compatibility, native error preservation, cancellation, partial observations and completed-call history, retained sessions and process cleanup. These tests do not replace live cancellation or preview-lifecycle acceptance.

The runtime files tested are the migration commit containing this document; documentation added after the real model runs does not change those runtime files.

## Native preview investigation

A genuine zero-model shell task, with producer-issued thread and turn IDs, successfully published an updating native Calculator preview into the ordinary GUI. Cleanup did not pass: the task-owned previews and cursor persisted throughout an 88-second timeline after the signed end notification.

The three completion paths are distinct:

- GUI app-server `turn/completed`: its native listener invokes completed-thread handling, including the conditional 30-second dismissal timer.
- NodeREPL hidden `turn_ended`: the shipped browser service registers cleanup; the inspected Sky/macOS provider does not. Its successful empty response is not a macOS cleanup receipt.
- Signed client `turn-ended`: successful process exit did not prove matching native-service state was retired.

A subsequent isolated official WebSocket experiment proved that two initialized clients attached to the same backend can receive the same genuine shell-turn completion, without model execution or a writer conflict. The experiment first seeded its own persisted session, then resumed it through the second client before issuing the test turn. Both received the identical completed turn. The owned process group and temporary state were removed.

Evidence: `cu-owned-ws-backend.mjs` and `cu-owned-ws-result.jsonl` in the task evidence directory. This establishes notification fanout, not GUI-host or cursor cleanup. The already-running ordinary GUI uses its own existing connection; startup environment variables do not retarget it.

## Remaining acceptance

Do not claim the full computer-use goal is complete until these have real evidence:

- GUI-owned terminal-event delivery and preview/cursor/sharing retirement.
- Host selection, reopening after empty stacks and repeated preview activation.
- Native cursor, motion and visual-cue parity during live operation.
- Completion, cancellation, failure and session-close behavior on the real model path.
- Safe concurrent and delayed completion, without interfering with other tasks or publishing unrelated cached app controllers.
- Before/after timing that separates native execution from model turnaround.
- Final focused installation into personal Pi configuration and scratch-resource cleanup.

No private GUI relay, fabricated model/account/task context, signature bypass or policy bypass was added to this implementation.
