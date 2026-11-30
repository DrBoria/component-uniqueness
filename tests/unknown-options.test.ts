import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { normalizeOptions } = require("../dist/config.js");

const root = path.resolve(__dirname, "..");

describe("options", () => {
	it("an option the rule does not know is refused, not ignored", () => {
		expect(() => normalizeOptions({ root, weights: { shape: 0.5, look: 0.5 } })).toThrow(
			/unknown weights key\(s\): shape, look/,
		);
		expect(() => normalizeOptions({ root, frameworks: ["react"] })).toThrow(/unknown option\(s\): frameworks/);
		expect(() => normalizeOptions({ root, weights: { structure: 1.5 } })).toThrow(
			/weights\.structure must be a number from 0 to 1/,
		);
	});

	it("the lanes a weight may name", () => {
		const weights = { name: 0.1, structure: 0.4, styles: 0.15, behavior: 0.15, a11y: 0.1, framework: 0.1 };
		// Zero is a weight: a lane the owner switched off is not "missing".
		expect(normalizeOptions({ root, weights: { ...weights, name: 0 } }).weights).toEqual({ ...weights, name: 0 });
	});
});
