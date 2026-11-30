import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { normalizeOptions, DEFAULT_MEMORY_BUDGET } = require("../dist/config.js");
const { rules } = require("../dist/index.js");

describe("the components memory budget", () => {
	it("is a rule option like any other, defaulting to the tool's own number", () => {
		expect(normalizeOptions({ memoryBudget: 256 }).memoryBudget).toBe(256);
		expect(normalizeOptions({}).memoryBudget).toBe(DEFAULT_MEMORY_BUDGET);
		expect(() => normalizeOptions({ memoryBudget: 0 })).toThrow(/memoryBudget must be a positive number/);
	});

	it("is declared in the rule schema, so a config can set it", () => {
		const schema = rules["component-uniqueness"].meta.schema[0];

		expect(schema.properties.memoryBudget).toEqual({ type: "number" });
	});
});
