import React from "react";
import { Loader } from "@md-code/components/loading";
import type { StatusKeyOf } from "@md-code/styles";
import type { DefaultTheme } from "styled-components";

/**
 * Legacy `state` vocabulary mapped to the closest contract status key. The key
 * is looked up in the nearest theme's `colors.status` map; a theme that does not
 * declare it falls back to its section pair, so the component stays
 * theme-agnostic (README §3.4). `processing`/`queued` also turn on the loader.
 */
const LEGACY_STATES = {
	not_calculated: { label: "Not Calculated", status: "neutral" },
	queued: { label: "Processing", status: "pending" },
	processing: { label: "Processing", status: "pending" },
	failed: { label: "Failed", status: "failed" },
	success: { label: "Success", status: "success" },
} as const;

export type LegacyStateValue = keyof typeof LEGACY_STATES;

export interface StatusLabelProps<TTheme extends DefaultTheme = DefaultTheme> {
	/** Text shown next to the dot. */
	label?: string;
	/**
	 * Any key of the current theme's `colors.status` map (README §3.4). Legal keys
	 * come from `DefaultTheme`; the library default is the open `string`.
	 */
	$status?: StatusKeyOf<TTheme>;
	isLoading?: boolean;
	/** Legacy convenience: resolves a known state to a `$status` key and label. */
	state?: LegacyStateValue | string;
}

/**
 * A status badge: a dot plus a label whose colours are resolved from the
 * current theme's status map (README §3.4).
 */
export const StatusLabel = <TTheme extends DefaultTheme = DefaultTheme>({
	label,
	$status,
	isLoading,
	state,
}: StatusLabelProps<TTheme>) => {
	const legacy = state ? LEGACY_STATES[state as LegacyStateValue] : undefined;

	let finalLabel = label;
	let finalStatus = $status;
	let finalLoading = isLoading;

	if (state && legacy) {
		if (finalLabel === undefined) finalLabel = legacy.label;
		if (finalStatus === undefined) finalStatus = legacy.status as StatusKeyOf<TTheme>;
		if (state === "queued" || state === "processing") finalLoading = true;
	} else if (state && finalLabel === undefined) {
		finalLabel = state;
	}

	return (
		<StateContainer $status={finalStatus}>
			{finalLoading ? <Loader $size="small" /> : <StatusDot className="status-dot" />}
			<span>{finalLabel || "Unknown"}</span>
		</StateContainer>
	);
};

import styled from "styled-components";

/**
 * The status badge surface plus its content. Both colours are resolved from the
 * nearest theme's `colors.status` map for `$status`, falling back to the plain
 * section pair when the theme has no such key (README §3.4).
 */
export const StateContainer = styled.div<{ $status?: string }>`
	display: inline-flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	position: relative;
	padding: ${({ theme }) => theme.offsets.elementContent};

	/* The badge is a section surface separated from its neighbours by a border
     in the section content colour (В3); the radius is the theme's. */
	border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
	border-radius: ${({ theme }) => theme.border.radius};
	background-color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.background ?? theme.colors.section};
	color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.sectionContent};
`;

/**
 * The status dot is filled with the badge's content colour via `currentColor`:
 * the dot is a glyph read on the surface, so it reuses the label's colour.
 */
export const StatusDot = styled.div`
	width: ${({ theme }) => theme.elements.icons.width};
	height: ${({ theme }) => theme.elements.icons.height};

	/* The dot's silhouette is the theme's surface radius: viking (0) is square,
     glass (12px, clamped to half the 20px dot) is round. */
	border-radius: ${({ theme }) => theme.border.radius};
	background-color: currentcolor;

	/* The baseline viking dot carried a weak accent glow; glow is a shadow in
     the accent colour, derived — the same pattern the Button uses (README §5.3).
     The blur radius is derived from the dot size (half of it), not stored. */
	box-shadow: 0 0 calc(${({ theme }) => theme.elements.icons.width} / 2)
		color-mix(in srgb, ${({ theme }) => theme.colors.highlighted} 20%, transparent);
	position: relative;
	flex-shrink: 0;
`;
