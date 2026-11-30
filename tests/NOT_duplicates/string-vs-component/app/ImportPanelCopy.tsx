import React from "react";
import { TooltipPrimitive } from "./TooltipPrimitive";
import { Icon } from "./Icon";
import { TokenActionBar } from "./TokenActionBar";

export type ImportPanelCopyProps = {
	code: string;
	ible: boolean;
	erefreshing: (move: () => void) => void;
	onvertToText: () => void;
};

export const ImportPanelCopy: React.FC<ImportPanelCopyProps> = ({ code, ible, erefreshing, onvertToText }) => {
	return (
		<span>
			<TooltipPrimitive content="To">
				<span>
					<Icon name="in" />
				</span>
				<TokenActionBar onRefresh={erefreshing} onConvert={onvertToText} />
				<svg />
			</TooltipPrimitive>
		</span>
	);
};
