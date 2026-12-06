import React from "react";

export const Spinner = () => (
	<svg viewBox="0 0 24 24" role="img" aria-label="spinner">
		<g>
			<circle cx="12" cy="12" r="10" />
			<path d="M6 12h12" />
			<path d="M12 6v12" />
			<path d="M4 4l16 16" />
			<path d="M20 4L4 20" />
		</g>
	</svg>
);

export const Loading = () => (
	<div className="loading-shell">
		<Spinner />
	</div>
);
