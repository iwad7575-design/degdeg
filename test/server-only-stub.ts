// `server-only` unconditionally throws when required outside Next's webpack
// build (it relies on Next aliasing it to a no-op for server bundles). Vitest
// runs plain Node, so vitest.config.ts aliases the real package to this
// empty stub — the guard still works for real `next build`/`next dev`.
export {};
