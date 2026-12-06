"use strict";

import { entries } from "remeda";

const UNRESOLVED_VALUE_RE = /var\(|url\(|@import|calc\(\s*var\(/i;

const cssTextToStyles = (text) => {
	const css = {};
	const unresolved = [];
	if (typeof text !== "string") return { css, unresolved };
	const clean = text.replace(/\/\*[\s\S]*?\*\//g, "");
	for (const decl of clean.split(";")) {
		const idx = decl.indexOf(":");
		if (idx < 0) continue;
		const prop = decl.slice(0, idx).trim();
		const value = decl.slice(idx + 1).trim();
		if (!prop || !value) continue;
		if (prop.startsWith("@") || prop.startsWith("$") || value.includes("{")) continue;
		if (!/^[a-zA-Z-]+$/.test(prop)) continue;
		const p = prop.toLowerCase();
		if (UNRESOLVED_VALUE_RE.test(value)) {
			unresolved.push(`${p}: ${value}`);
			continue;
		}
		if (!Object.prototype.hasOwnProperty.call(css, p)) css[p] = [];
		if (!css[p].includes(value)) css[p].push(value);
	}
	return { css, unresolved };
};

const camelToKebab = (name) => String(name).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const styleObjectToText = (obj) => {
	const parts = [];
	for (const [k, v] of entries(obj || {})) {
		if (v === undefined || v === null) continue;
		const val = Array.isArray(v) ? v.join(", ") : String(v);
		parts.push(`${camelToKebab(k)}: ${val}`);
	}
	return parts.join("; ");
};

const mergeStyles = (a, b) => {
	const out = {};
	for (const [prop, values] of entries(a)) out[prop] = [...values];
	for (const [prop, values] of entries(b)) {
		if (!Object.prototype.hasOwnProperty.call(out, prop)) {
			out[prop] = [...values];
			continue;
		}
		for (const v of values) {
			if (!out[prop].includes(v)) out[prop].push(v);
		}
	}
	return out;
};

const mergeProfiles = (a, b) => ({
	css: mergeStyles(a.css, b.css),
	unresolved: [...a.unresolved, ...b.unresolved],
});

export {
	cssTextToStyles,
	camelToKebab,
	styleObjectToText,
	mergeStyles,
	mergeProfiles,
};
