import React from "react";

/**
 * The shared component both consumers render: a banner with a title, a subtitle
 * and a dismiss button. Every node of this file is one usage's expanded DOM —
 * the pair the same-import filter cuts shares it, so none of it reaches the
 * matcher after the cut.
 */
export const Banner = () => (
	<div className="banner">
		<span className="banner__title">Storage almost full</span>
		<span className="banner__subtitle">Clean up the old uploads to keep uploading.</span>
		<button type="button" className="banner__dismiss" aria-label="Dismiss banner">
			<span className="banner__dismiss-glyph" aria-hidden="true">
				×
			</span>
		</button>
	</div>
);
