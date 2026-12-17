"use strict";

import {
	styledDeclarations,
	available as styledAvailable,
} from "./styled-components";
import { cssTextToStyles } from "./style";
import type { TreeLimits } from "./react";

const declarationsCache = new WeakMap();

const declarationsOf = (sf, limits) => {
	const cached = declarationsCache.get(sf);
	if (cached && cached.limits === limits) return cached.declarations;
	const declarations = styledDeclarations(sf, limits);
	declarationsCache.set(sf, { limits, declarations });

	return declarations;
};

const buildStyledResolver = () => {
	if (!styledAvailable()) return null;
	return (tag, sf, limits) => {
		if (!sf || !tag) return null;
		const info = declarationsOf(sf, limits).get(tag);
		if (!info) return null;
		const { css, unresolved } = cssTextToStyles(info.cssText);
		return {
			baseTag: info.baseTag,
			componentRef: info.componentRef,
			styleObj: css,
			unresolved: [...unresolved, ...info.unresolved],
		};
	};
};

export { buildStyledResolver };
