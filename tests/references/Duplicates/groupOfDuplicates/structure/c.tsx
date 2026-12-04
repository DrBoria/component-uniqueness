import React from "react";
import type { IconName } from "@md-code/components/icons";
import { LucideIcon } from "@md-code/components/icons";
import { Loader } from "@md-code/components/loading";
import type { StatusKeyOf } from "@md-code/styles";
import type { DefaultTheme } from "styled-components";

export type ButtonSize = "small" | "medium" | "large" | "icon";
export type ButtonWeight = "bold" | "hollow" | "outline" | "light" | "none" | "link";
/**
 * `active` and `passive` are the two contract tones (highlighted / section
 * pairs). Any other value is a key of the current theme's `colors.status` map:
 * the theme defines what `negative` means, the component only looks it up
 * (README §3.4). `TTheme` defaults to the open `DefaultTheme`, so the library
 * compiles standalone; the consuming app narrows it by augmenting
 * `styled-components` `DefaultTheme`.
 */
export type ButtonTone<TTheme extends DefaultTheme = DefaultTheme> = "active" | "passive" | StatusKeyOf<TTheme>;

export interface ButtonProps<TTheme extends DefaultTheme = DefaultTheme>
	extends React.ButtonHTMLAttributes<HTMLButtonElement> {
	$fullWidth?: boolean;
	/* Legacy props support */
	icon?: IconName;
	iconPosition?: "left" | "right";

	/* New props */
	iconLeft?: IconName;
	iconRight?: IconName;

	text?: string;
	isLoading?: boolean;
	children?: React.ReactNode;
	tone?: ButtonTone<TTheme>;
	weight?: ButtonWeight;
	size?: ButtonSize;
}

const Button = <TTheme extends DefaultTheme = DefaultTheme>({
	icon,
	iconPosition = "left",
	iconLeft,
	iconRight,
	text,
	isLoading = false,
	children,
	disabled = false,
	className,
	size = "medium",
	tone = "active",
	weight = "bold",
	$fullWidth = false,
	...props
}: ButtonProps<TTheme>) => {
	const hasContent = Boolean(text || children);

	// Resolve icons: favor new props, fallback to legacy
	const resolvedIconLeft = iconLeft || (icon && iconPosition === "left" ? icon : undefined);
	const resolvedIconRight = iconRight || (icon && iconPosition === "right" ? icon : undefined);

	// Auto-detect icon mode if no content
	const isIconOnly = (resolvedIconLeft || resolvedIconRight) && !hasContent && !isLoading;
	const effectiveSize = isIconOnly ? "icon" : size;

	return (
		<StyledButton
			className={className}
			$tone={tone}
			$weight={weight}
			$size={effectiveSize}
			$fullWidth={$fullWidth}
			disabled={disabled || isLoading}
			{...props}
		>
			{isLoading && <Loader />}
			{!isLoading && resolvedIconLeft && <LucideIcon name={resolvedIconLeft} />}
			{hasContent && (
				<span>
					{text}
					{children}
				</span>
			)}
			{!isLoading && resolvedIconRight && <LucideIcon name={resolvedIconRight} />}
		</StyledButton>
	);
};

export { Button };

import styled, { css } from "styled-components";
import type { ButtonSize, ButtonTone, ButtonWeight } from "./index";

/**
 * The button surface. Weight picks the colour pair (contract tones or a status
 * key), size picks spacing/typography; the rest is read from the theme
 * contract only, so the button stays theme-agnostic.
 */
export const StyledButton = styled.button<{
	$tone: ButtonTone;
	$weight: ButtonWeight;
	$size: ButtonSize;
	$fullWidth?: boolean;
}>`
	display: flex;
	align-items: center;
	justify-content: center;

	/* Structural anchor for geometry.imprint, which the theme places into ::after. */
	position: relative;
	border: none;
	cursor: pointer;
	${({ $fullWidth }) =>
		$fullWidth &&
		css`
			width: 100%;
		`}
	height: ${({ theme }) => theme.elements.form.height};
	${({ $size, theme }) =>
		$size !== "icon" &&
		css`
			gap: ${theme.offsets.betweenElements};
		`}

	&:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	${(props) => {
		const { theme, $tone: tone, $weight: weight, $size: size } = props;

		// Стили для веса кнопки
		let weightStyles = css`
			/* empty */
		`;
		// `active`/`passive` are the two contract tones; every other tone is a
		// key of the application's open status map, falling back to the zone.
		const tonePair = (() => {
			if (tone === "active") {
				return { background: theme.colors.highlighted, content: theme.colors.highlightedContent };
			}
			if (tone === "passive") {
				return { background: theme.colors.section, content: theme.colors.sectionContent };
			}
			return (
				theme.colors.status?.[tone] ?? {
					background: theme.colors.section,
					content: theme.colors.sectionContent,
				}
			);
		})();

		const color = tonePair.background;
		const colorText = tonePair.content;

		switch (weight) {
			case "bold":
				weightStyles = css`
					background-color: ${color};
					color: ${colorText};
				`;
				break;
			case "outline":
			case "hollow":
				weightStyles = css`
					border: ${theme.border.size} solid ${colorText};
					background-color: transparent;
					color: ${colorText};
				`;
				break;
			case "light":
				weightStyles = css`
					background-color: transparent;
					color: ${colorText};
				`;
				break;
			case "link":
				weightStyles = css`
					background-color: transparent;
					color: ${colorText};
					text-decoration: underline;
				`;
				break;
			case "none":
				weightStyles = css`
					background-color: transparent;
					color: inherit;
				`;
				break;
			default:
				weightStyles = css`
					background-color: ${color};
					color: ${colorText};
				`;
		}

		let sizeStyles = css`
			/* empty */
		`;

		switch (size) {
			case "small":
				sizeStyles = css`
					padding: ${theme.offsets.elementContent};
					font-size: ${theme.font.sizes.small};
				`;
				break;
			case "medium":
				sizeStyles = css`
					padding: ${theme.offsets.elementContent};
					font-size: ${theme.font.sizes.regular};
				`;
				break;
			case "large":
				sizeStyles = css`
					padding: ${theme.offsets.section};
					font-size: ${theme.font.sizes.regular};
				`;
				break;
			case "icon":
				sizeStyles = css`
					padding: ${theme.offsets.elementContent};
					width: ${theme.elements.icons.width};
					height: ${theme.elements.icons.height};
				`;
				break;
			default:
				sizeStyles = css`
					padding: ${theme.offsets.elementContent};
					font-size: ${theme.font.sizes.regular};
				`;
		}

		return css`
			${weightStyles}
			${sizeStyles}

      /*
       * Everything below is read from theme-contract fields only. The Button
       * never inspects the active theme's name, so any theme that supplies
       * geometry/effects/font values renders correctly — a custom theme gets
       * these decorations for free. The former depth/glow scales collapse into
       * the resting section shadow plus one weak accent glow derived from the
       * highlighted colour (README §5.3): glow is a shadow in the accent colour,
       * not a stored scale.
       */
      border-radius: ${theme.border.radius};
			clip-path: ${theme.geometry.shape};

			/*
       * effects.texture is ONE string per theme (README §4.1, §5.3): a paper/
       * noise theme supplies a url() that is legal only in background-image;
       * a glass theme supplies blur() that is legal only in backdrop-filter.
       * The Button must stay theme-agnostic (no theme-name gates), so the same
       * value is handed to BOTH properties. Each property independently keeps
       * the value it understands and ignores the other: blur(10px) in
       * background-image computes to none, and the noise url() left in
       * backdrop-filter is visually inert (verified in Chromium: a render is
       * byte-identical to backdrop-filter none). Every theme therefore
       * textures the surface through its own property without a name check.
       */
			background-image: ${theme.effects.texture};
			backdrop-filter: ${theme.effects.texture};
			box-shadow:
				${theme.shadows.section},
				0 0 10px color-mix(in srgb, ${theme.colors.highlighted} 20%, transparent);
			font-family: ${theme.font.family.text};

			/* Typographic role comes from the theme (README §4.2, §5.5, §6): viking
       * paints its text uppercase at 700, liquidGlass sentence-case at 400. */
			font-weight: ${theme.font.weight.text};
			text-transform: ${theme.font.transform.text};
			letter-spacing: ${theme.font.spacing};

			/*
       * geometry.imprint is theme DATA, not component code (README §5.4, §6):
       * a ready CSS fragment the theme builds from its own silhouette/colour/
       * border values — viking's engraved accent outline, liquidGlass's glass
       * frame. The Button only attaches it to ::after; it never constructs it
       * or branches on a theme name, so any theme gets its own imprint for free.
       * The position: relative on the base rule anchors this pseudo-element.
       */
			&::after {
				${theme.geometry.imprint}
			}

			/*
       * States belong to the theme (README §4.3): the Button only attaches the
       * interaction fragments and owns no motion values of its own.
       */
			&:hover {
				${theme.effects.interaction.hover}
			}

			&:active {
				${theme.effects.interaction.active}
			}

			&:focus-visible {
				${theme.effects.interaction.focus}
			}
		`;
	}}
`;
