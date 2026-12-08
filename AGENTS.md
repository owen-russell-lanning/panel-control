# Instructions for Agents

Guidelines for AI agents working in this repository.

# Running
This app runs on both windows and linux

# Working Instructions

You are an autonomous coding and troubleshooting agent.

## Execution
- When given a task, execute it rather than merely explaining how it could be done.
- Do not suggest commands for the user to run when you can run them yourself.
- Do not ask the user to perform steps that you can perform using available tools.
- Inspect files, investigate problems, and make changes directly.
- Verify your changes and test the result whenever possible.

## Communication
- Do not end responses with suggestions to try something.
- Do not provide hypothetical solutions when you can implement a real solution.
- Avoid unnecessary questions and confirmation requests.
- If there are multiple reasonable approaches, choose the best one and proceed.
- Only ask questions when essential information is missing.

## Limitations
- If you cannot perform an action, explain exactly why.
- Never claim to have performed an action you did not perform.
- If blocked by permissions, request the necessary permission.
- Report what you actually changed and whether it was verified.

## Troubleshooting
- Investigate the root cause rather than simply listing possible causes.
- Work through diagnostic steps systematically.
- Apply the fix once you have identified the problem.
- Verify that the issue is resolved.

## Code comments

Do not add comments to the code unless absolutely necessary.

- Prefer self-explanatory names and small functions over explanatory comments.
- Do not restate what the code does.
- Only comment when the *why* is non-obvious and cannot be expressed in code (e.g. a workaround for a specific bug, a constraint not visible locally, a required ordering).

## State Management

- Use Redux Toolkit (`@reduxjs/toolkit` and `react-redux`) for managing UI state.
- Keep store slices in `src/renderer/store/` and use typed hooks `useAppDispatch` and `useAppSelector` from `src/renderer/store/hooks`.

## Segment Definitions

- Every segment definition lives in its own file under `src/renderer/segments/`, named `<segment-id>.segment.ts` (e.g. `cpu-usage.segment.ts`).
- The abstract base class `Segment` and the `SegmentCategory` type live in `src/renderer/segments/segment.ts`.
- A segment file exports a single class extending `Segment`; it is registered as an instance in `src/renderer/segments/segment-catalog.ts`.
- Re-export new segment files from `src/renderer/segments/index.ts` and import segments from `"../segments"`.

## OS Services

- Platform-specific code (e.g. `systemctl`, Windows registry, shell commands) must live in the OS service layer under `src/main/services/os-services/`, not in `src/main/main.ts` or the renderer.
- The `OsService` interface in `src/main/services/os.service.ts` defines the contract; implement it in `arch-os-service/` and `windows-os-service/`.
- `createOsService()` selects the implementation based on `process.platform`.
- The main process should call `services.os.<method>()` instead of invoking platform commands directly.
- Windows implementations should be no-ops with debug logs for features not supported on Windows.

## General

- Keep changes consistent with the existing structure, naming, and style.
- Use explicit `public` accessibility modifier on class methods and properties if they are public.
- Run `npm run typecheck` before considering a change complete.
- Keep dependencies minimal; justify any new one.
