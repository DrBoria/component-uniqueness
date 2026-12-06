"use strict";

// PATH VOCABULARY: which layer a file belongs to, and whether one canonical may
// duplicate another. Nothing here walks the tree or decides which files are read —
// the index asks ESLint (`scope/`), so the rule and the index always see the same
// corpus by construction.

import { DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import { SUPPORTED_FRAMEWORKS, SUPPORTED_STYLE_SYSTEMS } from "@md-code/component-uniqueness/constants";
import * as path from "node:path";

import { canonicalRoot, relPosix } from "@md-code/utils/fs";

// A component's framework decides how props/events are read; an unknown value is
// not an error (only the schema enumerates them), it is the default.
const resolveFramework = (value: unknown) => {
	const name = String(value ?? DEFAULTS.framework);

	return SUPPORTED_FRAMEWORKS.includes(name) ? name : DEFAULTS.framework;
};

const resolveStyleSystem = (value: unknown) => {
	const name = String(value ?? DEFAULTS.styleSystem);

	return SUPPORTED_STYLE_SYSTEMS.includes(name) ? name : DEFAULTS.styleSystem;
};

// `["pkg", "./src/ui/"]` → `["pkg/", "src/ui/"]`: posix, trailing slash, so the
// prefix test is exact (`src/ui` never matches `src/uikit`). A folder may name a
// place OUTSIDE the analysed repo (`../../packages/components`): the shared fs
// primitives resolve it (`canonicalRoot`) and `relPosix` says which side of the
// root it landed on — inside stays relative, outside becomes absolute so the
// external canon's own paths match.
const normalizeFolders = (folders: unknown, root?: string): string[] => {
	if (!Array.isArray(folders)) return [];

	return folders
		.map((folder) => {
			if (typeof folder === "string") return folder;
			if (folder !== null && typeof folder === "object") return String(Reflect.get(folder, "path") ?? "");

			return "";
		})
		.map((folder) => folder.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, ""))
		.filter((folder) => folder.length > 0)
		.map((folder) => {
			// ONE PATH FORM: a folder is named the way the caller wrote it. An
			// absolute folder is made relative to the root, so no machine path enters
			// the index or the page; `../` stays the caller's own `../`.
			const named =
				root !== undefined && path.isAbsolute(folder)
					? relPosix(canonicalRoot(root), canonicalRoot(folder))
					: folder;

			return `${named}/`;
		});
};

// The layer is the folder's INDEX in the configured list; -1 means "not a
// canonical folder" (an app dir), which may see every layer.
const layerOf = (relPath: string, folders: string[]): number => {
	let layer = -1;
	for (let index = 0; index < folders.length; index += 1) if (relPath.startsWith(folders[index])) layer = index;

	return layer;
};

const folderRank = (relPath: string, folders: string[]): number => layerOf(relPath, folders);

const inComponentsFolder = (relPath: string, folders: string[]): boolean => layerOf(relPath, folders) >= 0;

// A component may duplicate a canonical in the SAME or a HIGHER layer only: the
// base a package builds on is not its own duplicate, but the shared canon is
// compared with itself too. App code (layer -1) sees everything.
const canSeeCanon = (
	appPath: string,
	canonPath: string,
	componentsFolder: string[],
	compareAll = false,
): boolean => {
	if (compareAll) return true;
	const folders = componentsFolder || [];
	const appLayer = layerOf(appPath, folders);
	const canonLayer = layerOf(canonPath, folders);

	return appLayer < 0 || canonLayer >= appLayer;
};

const inCanonicalDir = (relPath: string, dirs: string[]): boolean =>
	(dirs || []).some((dir) => relPath.startsWith(dir));

export {
	canSeeCanon,
	folderRank,
	inCanonicalDir,
	inComponentsFolder,
	layerOf,
	normalizeFolders,
	resolveFramework,
	resolveStyleSystem,
};
