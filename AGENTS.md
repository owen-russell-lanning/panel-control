# Instructions for Agents

Guidelines for AI agents working in this repository.

## Code comments

Do not add comments to the code unless absolutely necessary.

- Prefer self-explanatory names and small functions over explanatory comments.
- Do not restate what the code does.
- Only comment when the *why* is non-obvious and cannot be expressed in code (e.g. a workaround for a specific bug, a constraint not visible locally, a required ordering).

## State Management

- Use Redux Toolkit (`@reduxjs/toolkit` and `react-redux`) for managing UI state.
- Keep store slices in `src/store/` and use typed hooks `useAppDispatch` and `useAppSelector` from `src/store/hooks`.

## Segment Definitions

- Every segment definition lives in its own file under `src/segments/`, named `<segment-id>.segment.ts` (e.g. `cpu-usage.segment.ts`).
- The abstract base class `Segment` and the `SegmentCategory` type live in `src/segments/segment.ts`.
- A segment file exports a single class extending `Segment`; it is registered as an instance in `src/segments/segment-catalog.ts`.
- Re-export new segment files from `src/segments/index.ts` and import segments from `"../segments"`.

## General

- Keep changes consistent with the existing structure, naming, and style.
- Use explicit `public` accessibility modifier on class methods and properties if they are public.
- Run `npm run typecheck` before considering a change complete.
- Keep dependencies minimal; justify any new one.
