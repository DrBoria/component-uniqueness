"use strict";

const test = (match) => {
	// TWO CANONICAL COMPONENTS are compared with each other: one shared component
	// rendering another is a fact of the library's own shape, not an application
	// copy hiding a duplicate. Only an application side is excused by composition.
	if (match.app.canonical === true) return null;
	if ((match.app.usesCanonical || []).includes(match.canon.name)) {
		return `${match.app.name} renders ${match.canon.name} (composition, not a duplicate)`;
	}
	if ((match.canon.usesCanonical || []).includes(match.app.name)) {
		return `${match.canon.name} renders ${match.app.name} (composition, not a duplicate)`;
	}
	return null;
};

export const name = "drop-usages";
export { test };
