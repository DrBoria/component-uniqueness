"use strict";

// PATH VOCABULARY: which layer a file belongs to, and whether one canonical may
// duplicate another. Nothing here walks the tree or decides which files are read —
// the index asks ESLint (`scope/`), so the rule and the index always see the same
// corpus by construction.

import { DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import { SUPPORTED_FRAMEWORKS, SUPPORTED_STYLE_SYSTEMS } from "@md-code/component-uniqueness/constants";

import { inFolder } from "@md-code/utils/fs";
import { rootRelativeFolders } from "@md-code/eslint-plugin/config";

// CU FOLDERS CARRY A TRAILING SLASH ("canon/"); the shared `inFolder` wants the
// folder WITHOUT one (it appends the separator itself, at a segment edge). One
// place strips it, so no `startsWith("canon//")` bug hides in a call site.
const insideFolder = (relPath: string, folder: string): boolean => inFolder(relPath, folder.replace(/\/+$/, ""));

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

// `["pkg", "./src/ui/"]` → `["pkg/", "src/ui/"]`: the shared Value Object owns
// the ONE root-relative spelling (an absolute folder is made relative to the
// root); this tool keeps its trailing `/` so the prefix test is exact
// (`src/ui` never matches `src/uikit`).
const normalizeFolders = (folders: unknown, root = ""): string[] => rootRelativeFolders(folders, root).map((folder) => `${folder}/`);

// The layer is the folder's INDEX in the configured list; -1 means "not a
// canonical folder" (an app dir), which may see every layer. The containment
// question is the shared fs one — a segment edge, never a prefix of a longer
// name (`src/ui` is not `src/uikit`).
const layerOf = (relPath: string, folders: string[]): number => {
	let layer = -1;
	for (let index = 0; index < folders.length; index += 1) if (insideFolder(relPath, folders[index])) layer = index;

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

const inCanonicalDir = (relPath: string, dirs: string[]): boolean => (dirs || []).some((dir) => insideFolder(relPath, dir));

export {
	canSeeCanon,
	folderRank,
	inCanonicalDir,
	inComponentsFolder,
	insideFolder,
	layerOf,
	normalizeFolders,
	resolveFramework,
	resolveStyleSystem,
};
