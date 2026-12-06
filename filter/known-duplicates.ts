"use strict";

// known-duplicates — `knownDuplicates: [globA, globB, …]` names file sets whose
// duplication is known by construction (two IDE adapters implementing the same
// contract, a twin file per platform). An application file matching one entry
// and a canonical file matching a DIFFERENT entry excuse each other; every other
// pair is still compared and reported.

/** One path segment against one glob segment: `*` any run, `?` one character. */
const matchSegment = (pattern: string, value: string): boolean => {
	const width = value.length;
	const dp: boolean[][] = Array.from({ length: pattern.length + 1 }, () => new Array<boolean>(width + 1).fill(false));
	dp[0][0] = true;
	for (let i = 0; i <= pattern.length; i += 1) {
		for (let j = 0; j <= width; j += 1) {
			if (!dp[i][j] || i === pattern.length) continue;
			const character = pattern[i];
			if (character === "*") dp[i + 1][j] = true;
			if (character === "?" && j < width) dp[i + 1][j + 1] = true;
			if (character !== "*" && character !== "?" && j < width && character === value[j]) dp[i + 1][j + 1] = true;
		}
	}

	return dp[pattern.length][width];
};

/** A glob's segments against a path's segments: `**` spans zero or more of them. */
const matchSegments = (pattern: readonly string[], value: readonly string[]): boolean => {
	const dp: boolean[][] = Array.from({ length: pattern.length + 1 }, () => new Array<boolean>(value.length + 1).fill(false));
	dp[0][0] = true;
	for (let i = 0; i <= pattern.length; i += 1) {
		for (let j = 0; j <= value.length; j += 1) {
			if (!dp[i][j] || i === pattern.length) continue;
			if (pattern[i] === "**") {
				dp[i + 1][j] = true;
				if (j < value.length) dp[i][j + 1] = true;
			} else if (j < value.length && matchSegment(pattern[i], value[j])) {
				dp[i + 1][j + 1] = true;
			}
		}
	}

	return dp[pattern.length][value.length];
};

const matches = (pattern: string, relPath: string): boolean => {
	const path = relPath.split("\\").join("/");
	const segments = path.split("/");
	const base = segments[segments.length - 1];
	const glob = pattern.split("/");

	return matchSegments(glob, segments) || matchSegments(glob, [base]);
};

/** True when the two paths sit on two different entries of the known list. */
const isKnownDuplicate = (a: string, b: string, knownDuplicates: readonly string[]): boolean => {
	for (let left = 0; left < knownDuplicates.length; left += 1) {
		for (let right = 0; right < knownDuplicates.length; right += 1) {
			if (left === right) continue;
			const first = knownDuplicates[left];
			const second = knownDuplicates[right];
			if ((matches(first, a) && matches(second, b)) || (matches(first, b) && matches(second, a))) return true;
		}
	}

	return false;
};

export { isKnownDuplicate, matches };
