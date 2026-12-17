"use strict";

// drop-usages — a component that RENDERS the other one is a composition, not a
// copy. The check is a set question: the names a declaration renders
// (`usedNames`) against the canonical names the run configured. A canonical
// component composed by its own base is the library's own shape, not a hidden
// application copy, so only an application side is excused.

const test = (match) => {
	if (match.app.canonical === true) return null;
	const used = match.app.usesCanonical || [];
	if (used.includes(match.canon.name)) {
		return `${match.app.name} renders ${match.canon.name} (composition, not a duplicate)`;
	}
	const otherUsed = match.canon.usesCanonical || [];
	if (otherUsed.includes(match.app.name)) {
		return `${match.canon.name} renders ${match.app.name} (composition, not a duplicate)`;
	}

	return null;
};

export const name = "drop-usages";
export { test };
