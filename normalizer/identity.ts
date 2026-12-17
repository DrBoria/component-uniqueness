"use strict";

// ── WHERE AN IMPORTED NAME GOES ─────────────────────────────────────────────
//
// The parser asks one question per imported tag: does this binding stand for a
// declaration this product can name — the file that actually declares it, and
// the name there — or only for a package import it leaves as written. §5.4 makes
// the normalizer a pure function of the `SourceFile` and its `TypeChecker`, so
// the answer comes from the worker's `Project`'s checker, never from a graph the
// worker opens for a pass: the checker follows every re-export to the declaring
// file on the spot.
//
//   · a binding that resolves to a declaration inside the workspace → `workspace`
//     with that declaration's file + name (re-exports already followed).
//   · a binding that resolves to a package (.d.ts / node_modules / no file) or
//     resolves nowhere → `package` with the specifier as written.

import { Node, type SourceFile, type TypeChecker } from "ts-morph";

/** One resolved declaration: the file that declares the name, and the name there. */
export type ResolvedDeclaration = {
	readonly file: string;
	readonly name: string;
};

/** The identity resolver the parser reads through `opts`. */
export type IdentityResolver = {
	/** Where the `localName` bound from `specifier` in `file` is declared, or null when it is not a workspace declaration. */
	resolve(file: string, specifier: string, localName: string): ResolvedDeclaration | null;
};

const workspaceFile = (file: SourceFile): string | null => {
	const path = file.getFilePath();

	return path === null || path.length === 0 ? null : path;
};

/**
 * The resolver built from one file's `SourceFile` and the worker's `TypeChecker`.
 * A binding's declaration is answered by the checker itself: `getDefinitions`
 * walks every `export`/`export *` hop and names the file that carries the
 * declaration. A declaration inside a `.d.ts`, `node_modules` or no file at all
 * is NOT a workspace declaration — it reads as the package it was imported from,
 * exactly as the resolver's old graph outcome read it.
 */
const checkerResolverOf = (sourceFile: SourceFile, _checker: TypeChecker): IdentityResolver => ({
	resolve: (file, specifier, localName) => {
		if (sourceFile.getFilePath() !== file) return null;

		const declaration = sourceFile.getImportDeclaration(specifier);
		if (declaration === null) return null;

		const imported = declaration.getNamedImports().find((named) => Node.isIdentifier(named.getNameNode()) && named.getNameNode().getText() === localName);
		const defaultImport = declaration.getDefaultImport();
		const nameNode =
			imported !== undefined
				? imported.getNameNode()
				: defaultImport !== undefined && defaultImport.getText() === localName
					? defaultImport
					: null;
		if (nameNode === null || !Node.isIdentifier(nameNode)) return null;

		const definition = nameNode.getDefinitions()[0];
		if (definition === undefined) return null;

		const targetFile = workspaceFile(definition.getSourceFile());
		if (targetFile === null) return null;

		// A `.d.ts`, a library file or a stories/test/spec file is not a
		// declaration this product walks: leave the binding as the package it is.
		const name = definition.getNode().getText();

		return { file: targetFile, name };
	},
});

export { checkerResolverOf };
