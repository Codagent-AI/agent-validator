# agent-validator

## 1.16.1

### Patch Changes

- [#193](https://github.com/Codagent-AI/agent-validator/pull/193) Exclude `.worktrees/` and `.claude/worktrees/` from Biome's project scan, so `bun run lint` no longer fails with a nested root configuration error when a git worktree lives inside the repo.
- [#195](https://github.com/Codagent-AI/agent-validator/pull/195) Remove the Agent Factory routing workflow now that the factory is retired, and stop a review test's module mock from replacing the CLI stream helpers in every later test file.
- [#200](https://github.com/Codagent-AI/agent-validator/pull/200) Leave files matching an entry point's `exclude` patterns out of its review diff, for committed, uncommitted, and untracked changes alike, so excluded files such as generated results no longer reach reviewers.

## 1.16.0

### Minor Changes

- [#172](https://github.com/Codagent-AI/agent-validator/pull/172) Let projects that omit a `cli` block inherit CLI and model defaults from a user-level `~/.config/agent-validator/config.yml`, and make a review's own `model` take precedence over the adapter model from project or global `cli` settings (previously the adapter model silently won).
- [#190](https://github.com/Codagent-AI/agent-validator/pull/190) Add an end-to-end eval that measures a reviewer setup by what a coding agent actually fixes and what the whole validator loop costs, and drop the Haiku 5.5 budget reviewer recommendation based on its results.

### Patch Changes

- [#170](https://github.com/Codagent-AI/agent-validator/pull/170) Have the `validator-run` skill record review decisions with `agent-validate update-review fix`/`skip` instead of hand-editing `validator_logs` JSON, which Claude Code's auto mode blocks as log tampering.
- [#177](https://github.com/Codagent-AI/agent-validator/pull/177) Fix incomplete Claude review token usage by summing every thread and model series from the latest OTel export, so uncached input and subagent usage are no longer dropped and successful reviews report a complete total.
- [#179](https://github.com/Codagent-AI/agent-validator/pull/179) Keep parallel reviews from losing their final metrics record on slow storage by queueing metrics writes within a process, retrying failed terminal writes with backoff, and warning if a write still fails.
- [#184](https://github.com/Codagent-AI/agent-validator/pull/184) Retry a review once when the reviewer's reply contains no JSON object, and stop Claude reviewers from reporting findings through the `ReportFindings` tool instead of their final message.
- [#185](https://github.com/Codagent-AI/agent-validator/pull/185) Pin this repository's factory routing to agent-factory `2445e6d`, so new Bug issues go to Backlog and reach the factory only when moved to Ready.
- [#186](https://github.com/Codagent-AI/agent-validator/pull/186) Ignore the unpatched sprintf-js advisory (GHSA-hp3w-g68c-fv3c) in the `security-deps` check, since sprintf-js is only reached through a CLI binary the library never loads.
- [#188](https://github.com/Codagent-AI/agent-validator/pull/188) Keep `update-review` fix/skip IDs stable while violations are resolved, so IDs printed by `run --report` or `update-review list` keep pointing to the same violation across review files.
- [#189](https://github.com/Codagent-AI/agent-validator/pull/189) Publish a 2026-10-14 eval report comparing Haiku 5.5 with Sonnet 5.5 as a Claude Code reviewer, and list the recommended reviewer configurations in the README.
- [#191](https://github.com/Codagent-AI/agent-validator/pull/191) Take validator snapshots with Git plumbing and temporary index files instead of `git stash push`/`pop`, so validation no longer resets the index, clears in-progress merge, cherry-pick, or revert state, or briefly empties the working tree; also update Zod to 4.6.7.

## 1.15.0

### Minor Changes

- [#154](https://github.com/Codagent-AI/agent-validator/pull/154) Accept a reviewer CLI, model, and effort override exported by Agent Runner, so the Runner profile decides who reviews without rewriting the project's tracked `.validator/config.yml`, and advertise the override on the `metrics capabilities` handshake.
- [#166](https://github.com/Codagent-AI/agent-validator/pull/166) Apply the configured reasoning effort to Claude reviews and record the resolved effort in review telemetry, including for failed runs.
- [#167](https://github.com/Codagent-AI/agent-validator/pull/167) Record Claude Code's reported dollar cost in review telemetry and make dollar cost a first-class eval metric, with a new 2026-09-29 eval report.

### Patch Changes

- [#151](https://github.com/Codagent-AI/agent-validator/pull/151) Connect repository issues to agent-factory routing.
- [#152](https://github.com/Codagent-AI/agent-validator/pull/152) Fix issue event parsing in the factory routing deployment.
- [#156](https://github.com/Codagent-AI/agent-validator/pull/156) Route issues retyped as Bug after creation to the factory.
- [#158](https://github.com/Codagent-AI/agent-validator/pull/158) Scope verification reruns to the iteration's `working_tree_ref` when `HEAD` is trusted, so reviewers stop re-raising already fixed or skipped violations and exhausting the retry limit.
- [#161](https://github.com/Codagent-AI/agent-validator/pull/161) Switch this repository's own validator reviews to Codex `gpt-6-sol` with medium thinking and drop GitHub Copilot as a reviewer.
- [#162](https://github.com/Codagent-AI/agent-validator/pull/162) Record the model and provider Codex reviews launch with, resolved from the Codex config and active profile, and derive uncached input tokens so review attempts can be priced.
- [#164](https://github.com/Codagent-AI/agent-validator/pull/164) Fall back to the Codex session rollout to record the model and provider a review actually used when launch resolution cannot determine them.

## 1.14.0

### Minor Changes

- [#150](https://github.com/Codagent-AI/agent-validator/pull/150) Add versioned per-invocation model identity and usage telemetry that survives failures, retries, and cleanup, with machine-readable snapshots and a durable export/acknowledgment CLI for downstream consumers.

## 1.13.2

### Patch Changes

- [#145](https://github.com/Codagent-AI/agent-validator/pull/145) Restructure the documentation into focused quickstart, configuration, validation, integration, and reference guides while correcting behavior descriptions against the current implementation.

- [#147](https://github.com/Codagent-AI/agent-validator/pull/147) Preserve the original incremental diff scope when retrying errored one-shot reviews, keep that scope local to the matching review job, and add process-level E2E regression coverage.

## 1.13.1

### Patch Changes

- [#143](https://github.com/Codagent-AI/agent-validator/pull/143) Update the bundled `agent-plugin` dependency to 0.1.4, harden Homebrew formula version validation so generated formula URLs must match the release version, and tighten `/validator-setup` so init-created `.validator/` scaffolds are treated as fresh installs instead of completed prior setups.

## 1.13.0

### Minor Changes

- [#142](https://github.com/Codagent-AI/agent-validator/pull/142) Add one-shot review suppression so AI reviews configured with `one_shot: true` (the default for the built-in `task-compliance` review) dispatch only on the first iteration; on reruns the gate preserves prior findings, synthesises pass/fail from stored violation state (`new` → fail, all `fixed` → pass, any `skipped` → passed_with_warnings), and records a new `preserved_one_shot` iteration log status that the log parser recognises as a pass-equivalent.

## 1.12.0

### Minor Changes

- [#141](https://github.com/Codagent-AI/agent-validator/pull/141) Add `--enable-builtin <name>` flag to `agent-validator init` that scaffolds opt-in built-in reviews (`task-compliance`, `test-integrity`) into `.validator/config.yml` with `enabled: false`, alongside the recommended review config and even when local AI reviews are opted out; when `.validator/` already exists, init prints a paste-ready YAML warning instead of editing the config.

## 1.11.4

### Patch Changes

- [#140](https://github.com/Codagent-AI/agent-validator/pull/140) Remove stale hook-support surfaces from init, adapter metadata, plugin packaging, docs, and current specs.

## 1.11.3

### Patch Changes

- [#139](https://github.com/Codagent-AI/agent-validator/pull/139) Allow model invocation for all shipped validator skills, require explicit confirmation before `validator-skip` advances the baseline, and add regression coverage so future skill frontmatter cannot disable model invocation.

## 1.11.2

### Patch Changes

- [#138](https://github.com/Codagent-AI/agent-validator/pull/138) Disclose that Claude reviewer usage is billed to the user during init, expose the release command to Codex agents for release preparation, and harden Copilot plugin tests against cross-file mock leakage.

## 1.11.1

### Patch Changes

- [#137](https://github.com/Codagent-AI/agent-validator/pull/137) Update the bundled `agent-plugin` dependency to 0.1.3 and use the canonical repository source for plugin updates.

## 1.11.0

### Minor Changes

- [#134](https://github.com/Codagent-AI/agent-validator/pull/134) Add a shared trust ledger for cross-worktree validation tracking, allowing validated state to carry across related worktrees.

### Patch Changes

- [#133](https://github.com/Codagent-AI/agent-validator/pull/133) Add Cursor adapter coverage to the eval harness, Composer-2 evaluation configs, and the April 2026 evaluation report.

- [#136](https://github.com/Codagent-AI/agent-validator/pull/136) Update the init flow to delegate skill and plugin installation to `agent-plugin`, support explicit development agent selection, improve local AI review setup, and use the latest bundled `agent-plugin` update behavior.

## 1.10.0

### Minor Changes

- [#131](https://github.com/Codagent-AI/agent-validator/pull/131) Add `test-integrity` built-in review for detecting test quality issues, and switch validator reviews to the `all-reviewers` strategy with Codex and Copilot adapter support

## 1.9.0

### Minor Changes

- [#129](https://github.com/Codagent-AI/agent-validator/pull/129) Add `--context-file` flag to pass structured context into validation runs, introduce a built-in `task-compliance` review that checks implementation against task requirements, and improve validator skill guidance

### Patch Changes

- [#128](https://github.com/Codagent-AI/agent-validator/pull/128) Fix change detector incorrectly reporting the validated file as changed after committing an unstaged fix

## 1.8.0

### Minor Changes

- [#122](https://github.com/Codagent-AI/agent-validator/pull/122) Add OpenCode CLI adapter, extending validator support to the OpenCode coding agent

### Patch Changes

- [#119](https://github.com/Codagent-AI/agent-validator/pull/119) Enable debug logging by default so validation output is visible without requiring manual configuration

- [#123](https://github.com/Codagent-AI/agent-validator/pull/123) Rewrite built-in review prompts and add dedicated security and error-handling review categories

- [#124](https://github.com/Codagent-AI/agent-validator/pull/124) Rebrand gauntlet to validator throughout the codebase, add combined reviews, and expand the eval framework with new test coverage

- [#125](https://github.com/Codagent-AI/agent-validator/pull/125) Fix config syntax errors and auto-select the review config during `init` to reduce manual setup steps

## 1.7.0

### Minor Changes

- [#120](https://github.com/Codagent-AI/agent-validator/pull/120) Add support for inline gate configs directly in `config.yml`, removing the need for separate per-gate config files

## 1.6.0

### Minor Changes

- [#117](https://github.com/Codagent-AI/agent-validator/pull/117) Add model resolution to GitHub Copilot adapter, allowing users to specify which LLM model Copilot should use when executing checks and reviews

## 1.5.1

### Patch Changes

- [#115](https://github.com/Codagent-AI/agent-validator/pull/115) Make `update` command resilient to missing `marketplace.json` or `plugin.json` entries, preventing crashes when these files lack expected fields

## 1.5.0

### Minor Changes

- [#113](https://github.com/Codagent-AI/agent-validator/pull/113) Update GitHub Copilot adapter to invoke `gh copilot` directly, enabling native plugin support and streamlined integration

## 1.4.0

### Minor Changes

- [#109](https://github.com/Codagent-AI/agent-validator/pull/109) Remove the stop hook and start hook feature, simplifying the hook lifecycle and reducing surface area for configuration errors

- [#110](https://github.com/Codagent-AI/agent-validator/pull/110) Rename Agent Gauntlet to Agent Validator across the entire project, including package name, CLI binary, documentation, and plugin manifests

### Patch Changes

- [#108](https://github.com/Codagent-AI/agent-validator/pull/108) Write execution state after a clean run to prevent the state file from being deleted when all checks pass, ensuring subsequent runs have accurate baseline data

## 1.3.0

### Minor Changes

- [#102](https://github.com/pacaplan/agent-gauntlet/pull/102) Add Codex as a supported coding agent with skill installation and an `update-all` prompt for batch-updating agent configurations

- [#103](https://github.com/pacaplan/agent-gauntlet/pull/103) Deliver validator skills and hooks as a Claude Code plugin, enabling automatic installation via the plugin system

- [#104](https://github.com/pacaplan/agent-gauntlet/pull/104) Add Cursor as a first-class coding agent with dedicated plugin support and configuration scaffolding

- [#105](https://github.com/pacaplan/agent-gauntlet/pull/105) Add `--report` flag for machine-readable validator output and `update-review` command for baton-based review integration

## 1.2.2

### Patch Changes

- [#100](https://github.com/pacaplan/agent-gauntlet/pull/100) Use exit codes for the `detect` command and update `validator-commit` skill to handle unexpected detect exit codes

## 1.2.1

### Patch Changes

- [#98](https://github.com/pacaplan/agent-gauntlet/pull/98) Fix stash untracked-to-tracked diff handling so `fixBase` correctly applies when files transition from untracked to tracked, with E2E test coverage for the code path

## 1.2.0

### Minor Changes

- [#95](https://github.com/pacaplan/agent-gauntlet/pull/95) Add `review-audit` command that aggregates AI review results across tabs with a cross-tab breakdown for easier analysis

### Patch Changes

- [#96](https://github.com/pacaplan/agent-gauntlet/pull/96) Fix skill installation in the `init` command by dynamically discovering skills from the `skills/` directory instead of using a hardcoded list

## 1.1.0

### Minor Changes

- [#91](https://github.com/pacaplan/agent-gauntlet/pull/91) Add per-review `enabled` flag and `--enable-review` CLI override to selectively activate individual reviews without modifying config files

- [#92](https://github.com/pacaplan/agent-gauntlet/pull/92) Add `skill-quality` reviewer that evaluates skill prompt adherence, and fix stale base branch detection to prevent false diff scope misses

- [#93](https://github.com/pacaplan/agent-gauntlet/pull/93) Add `validator-commit`, `validator-merge`, and `validator-issue` skills for streamlined commit, merge, and issue management workflows

### Patch Changes

- [#88](https://github.com/pacaplan/agent-gauntlet/pull/88) Remove trust level configuration, redesign failure output for better readability, and clean up obsolete code

- [#90](https://github.com/pacaplan/agent-gauntlet/pull/90) Fix stash `^3` parent check to correctly detect untracked files when scoping diffs for rerun commands

## 1.0.0

### Major Changes

- [#86](https://github.com/pacaplan/agent-gauntlet/pull/86) Remove the `validator-fix-pr`, `validator-push-pr`, and `wait-ci` commands, streamlining the CLI to focus on core verification functionality

### Minor Changes

- [#83](https://github.com/pacaplan/agent-gauntlet/pull/83) Add `agent-validate skip` command for bypassing specific gates, and upgrade bundled openspec skills to the latest versions

### Patch Changes

- [#84](https://github.com/pacaplan/agent-gauntlet/pull/84) Ensure the stdout Status line is written on all exit paths and remove `2>&1` redirections that were mixing stderr into stdout

- [#85](https://github.com/pacaplan/agent-gauntlet/pull/85) Revert ConsoleReporter output back to stderr and fix a process exit hang caused by pending stdout writes

## 0.15.5

### Patch Changes

- [#81](https://github.com/pacaplan/agent-gauntlet/pull/81) Move all ConsoleReporter output from stderr to stdout so agents can see gate results when running `agent-validate` via Bash tool

## 0.15.4

### Patch Changes

- [#78](https://github.com/pacaplan/agent-gauntlet/pull/78) Prevent verification mode from reporting false positives by fixing how pass/fail status is determined during verification runs

- [#79](https://github.com/pacaplan/agent-gauntlet/pull/79) Prevent event-loop blocking in review output evaluation by avoiding synchronous processing of large review results

## 0.15.3

### Patch Changes

- [#75](https://github.com/pacaplan/agent-gauntlet/pull/75) Replace CodeScene integration with Biome's built-in clean code lint rules for complexity and style analysis

- [#76](https://github.com/pacaplan/agent-gauntlet/pull/76) Replace OTel regex-based cost extraction with an O(n) line-based scanner for improved performance and reliability

## 0.15.2

### Patch Changes

- [#73](https://github.com/pacaplan/agent-gauntlet/pull/73) Add E2E integration tests for the `validator-setup` skill and refactor the stop-hook E2E test to use `bun:test` format for consistency

## 0.15.1

### Patch Changes

- [#70](https://github.com/pacaplan/agent-gauntlet/pull/70) Move skills from generated template strings to static distributable source files under `skills/`, simplifying maintenance and enabling direct file distribution

- [#71](https://github.com/pacaplan/agent-gauntlet/pull/71) Exclude `CLAUDECODE` env var from child processes to prevent the nesting guard from blocking stop-hook execution in Claude Code's latest channel

## 0.15.0

### Minor Changes

- [#64](https://github.com/pacaplan/agent-gauntlet/pull/64) Refactor `validator-run` to delegate log and JSON file processing to disposable haiku subagents, keeping the main agent's context window free of ephemeral detail

- [#65](https://github.com/pacaplan/agent-gauntlet/pull/65) Add `agent-validate status` CLI command, 3-tier subagent fallback strategy with Cursor `--trust` flag support, and prescriptive skill prompt improvements

- [#66](https://github.com/pacaplan/agent-gauntlet/pull/66) Add `capture-eval-issues` skill that uses a sonnet subagent to judge review violations and capture noteworthy ones into `evals/inventory.yml` for the eval framework

- [#67](https://github.com/pacaplan/agent-gauntlet/pull/67) Add per-adapter model resolution that automatically selects the highest-versioned CLI model matching a configured base name, with support for Cursor and Copilot adapters

- [#68](https://github.com/pacaplan/agent-gauntlet/pull/68) Update built-in `code-quality` review prompt to conditionally dispatch pr-review-toolkit agents (`code-reviewer`, `silent-failure-hunter`, `type-design-analyzer`) with inline fallback when agents are unavailable

## 0.14.0

### Minor Changes

- [#60](https://github.com/pacaplan/agent-gauntlet/pull/60) Add validator auto-invocation via skill frontmatter and start hooks, enabling automatic quality verification when coding tasks are detected

- [#62](https://github.com/pacaplan/agent-gauntlet/pull/62) Redesign `init` command with interactive CLI selection, reviewer setup, and checksum-based change detection for idempotent re-runs

### Patch Changes

- [#61](https://github.com/pacaplan/agent-gauntlet/pull/61) Remove openspec `tasks.md` and simplify the proposal workflow to reduce overhead

## 0.13.1

### Patch Changes

- [#58](https://github.com/pacaplan/agent-gauntlet/pull/58) Detect the default git branch dynamically instead of hard-coding `origin/main`, enabling correct behavior in repos that use `master` or other default branch names

## 0.13.0

### Minor Changes

- [#55](https://github.com/pacaplan/agent-gauntlet/pull/55) Improve `agent-validate init` command UX with better defaults, streamlined prompts, and a more intuitive setup flow

### Patch Changes

- [#56](https://github.com/pacaplan/agent-gauntlet/pull/56) Add time-window based loop detection for the stop hook, preventing repeated stop-hook triggers within a configurable time window

## 0.12.0

### Minor Changes

- [#52](https://github.com/pacaplan/agent-gauntlet/pull/52) Simplify `agent-validate init` to a lightweight scaffolding step and introduce a `/validator-setup` skill that guides users through full project configuration interactively

### Patch Changes

- [#53](https://github.com/pacaplan/agent-gauntlet/pull/53) Skip automatic branch cleanup after commit-merged when uncommitted changes exist, preventing accidental loss of in-progress work

## 0.11.0

### Minor Changes

- [#50](https://github.com/pacaplan/agent-gauntlet/pull/50) Remove Bun runtime requirement for end users — ship compiled JS to npm so `npm install -g agent-validator` works with just Node.js (>=18), replacing Bun's Glob with picomatch and adding a Bun.build()-based build pipeline

## 0.10.1

### Patch Changes

- [#47](https://github.com/pacaplan/agent-gauntlet/pull/47) Add stop-hook E2E integration test exercising the full lifecycle, generate adapter config during `agent-validate init` based on eval results, and update README documentation

## 0.10.0

### Minor Changes

- [#32](https://github.com/pacaplan/agent-gauntlet/pull/32) Add `rerun_command` field to check gates, allowing reviewers to specify a command for re-running failed checks

- [#33](https://github.com/pacaplan/agent-gauntlet/pull/33) Add OpenTelemetry telemetry for Claude and Gemini CLI adapters with span-based tracing of adapter runs

- [#35](https://github.com/pacaplan/agent-gauntlet/pull/35) Refactor built-in reviews from hardcoded logic to YAML configuration files with pure markdown prompt templates

- [#36](https://github.com/pacaplan/agent-gauntlet/pull/36) Add adapter telemetry instrumentation with debug log persistence for post-run diagnostics

- [#37](https://github.com/pacaplan/agent-gauntlet/pull/37) Add per-adapter configuration for tool use permissions and thinking budget allocation

- [#38](https://github.com/pacaplan/agent-gauntlet/pull/38) Add `validator-check` and `validator-status` skills for querying validator run state from within adapters

- [#40](https://github.com/pacaplan/agent-gauntlet/pull/40) Add eval framework for measuring adapter performance across structured test scenarios

- [#41](https://github.com/pacaplan/agent-gauntlet/pull/41) Add help skill providing contextual usage guidance for validator commands and configuration

- [#43](https://github.com/pacaplan/agent-gauntlet/pull/43) Add configurable N-deep log rotation with automatic cleanup when the retry limit is reached

### Patch Changes

- [#31](https://github.com/pacaplan/agent-gauntlet/pull/31) Fix auto-clean triggering on stale state and resolve post-validator PR creation and CI workflow bugs

- [#34](https://github.com/pacaplan/agent-gauntlet/pull/34) Add per-reviewer GATE_RESULT logging and track execution state changes for debugging review pipelines

- [#39](https://github.com/pacaplan/agent-gauntlet/pull/39) Fix TypeScript compilation errors across adapter and reviewer modules

- [#42](https://github.com/pacaplan/agent-gauntlet/pull/42) Remove redundant comment on `buildHelpSkillBundle` function

- [#44](https://github.com/pacaplan/agent-gauntlet/pull/44) Add superpowers skill bundle for enhanced development workflows

- [#45](https://github.com/pacaplan/agent-gauntlet/pull/45) Add Gemini adapter to the eval test suite

## 0.9.0

### Minor Changes

- [#29](https://github.com/pacaplan/agent-gauntlet/pull/29) Implement auto-fix-pr feature for autonomous CI monitoring and fix wait-ci API response parsing

- [#25](https://github.com/pacaplan/agent-gauntlet/pull/25) Implement auto_push_pr stop hook workflow

- Add cursor stop hook for detecting and handling cursor adapter stops

- [#30](https://github.com/pacaplan/agent-gauntlet/pull/30) Prevent clean command from running during active validator run, properly skip unhealthy adapters, and include GitHub Actions failure logs in CI fix instructions

### Patch Changes

- [#27](https://github.com/pacaplan/agent-gauntlet/pull/27) Include stderr in adapter error messages for usage limit detection and prevent stale execution state from causing false auto-clean and phantom diffs

## 0.8.0

### Minor Changes

- [#22](https://github.com/pacaplan/agent-gauntlet/pull/22) [`c9df146`](https://github.com/pacaplan/agent-gauntlet/commit/c9df14610412d8ac29a4b33f61f1dc514b8b082b) Thanks [@pacaplan](https://github.com/pacaplan)! - ### Features

  - feat: replace preflight phase with runtime cooldown-based adapter filtering

  ### Other Changes

  - chore: add changeset for remove-pre-flight
  - spec: add migration scenario to REMOVED preflight requirement
  - spec: remove preflight checks

## 0.7.1

### Patch Changes

- [#21](https://github.com/pacaplan/agent-gauntlet/pull/21) [`50efe13`](https://github.com/pacaplan/agent-gauntlet/commit/50efe13ef843746a62dbdeb224badaa232b96c44) Thanks [@pacaplan](https://github.com/pacaplan)! - ### Fixes

  - fix: add timeout for adapters

  ### Other Changes

  - chore: add run duration to debug log
  - spec: archive changes
  - chore: add codescene health check
  - chore: fix test
  - chore: fix test

## 0.7.0

### Minor Changes

- [#19](https://github.com/pacaplan/agent-gauntlet/pull/19) [`cf9d924`](https://github.com/pacaplan/agent-gauntlet/commit/cf9d924a6b1d215e1200b8950f30c60403258e19) Thanks [@pacaplan](https://github.com/pacaplan)! - ### Features

  - Add structured logging via LogTape with stop-hook support
  - Extend stop hook configuration with `enabled` flag and environment variable overrides
  - Adopt Changesets for release workflow
  - Lower default run interval
  - Ask for base branch during init
  - Add prompt configurability

  ### Fixes

  - Harden stop hook against race conditions and improve diagnostics
  - Add `run_in_ci` default to test helper for CI stability
  - De-dupe jobs by working directory
  - Suppress LogTape meta logger stdout and expose `intervalMinutes` in stop-hook
  - Add status icons and `systemMessage` to stop-hook output

  ### Refactors

  - Simplify stop-hook by delegating interval check to executor
  - CodeScene hotspot pre-factoring

  ### CI

  - Add GitHub Releases on publish

## 0.6.0

### Minor Changes

- [#12](https://github.com/pacaplan/agent-gauntlet/pull/12) [`b596252`](https://github.com/pacaplan/agent-gauntlet/commit/b596252c66ef675c75fcdcc426e17bd01fcdcf7f) Thanks [@pacaplan](https://github.com/pacaplan)! - ### New Features

  - Add LogTape logger for structured logging with stop-hook support
  - Adopt Changesets for automated release workflow and changelog generation
  - Extend stop-hook configuration with `enabled` flag and environment variable overrides

  ### Improvements

  - Simplify stop-hook by delegating interval check to executor
  - Add status icons and systemMessage to stop-hook output
  - Expose `intervalMinutes` in stop-hook configuration
