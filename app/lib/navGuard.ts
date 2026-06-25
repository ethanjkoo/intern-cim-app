// Lightweight cross-component guard so the persistent Sidebar can warn before
// navigating away from in-progress, unsaved work owned by a page component.
// The page registers an `isDirty` probe; the Sidebar consults it on nav clicks.
export const navGuard: { isDirty: () => boolean } = { isDirty: () => false };
