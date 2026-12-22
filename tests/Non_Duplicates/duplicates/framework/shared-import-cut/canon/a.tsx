import React from "react";

import { Banner } from "./lib/shared";

// The canonical consumer: the storage warning sits inside a div wrapper.
export const StoragePanel = () => (
	<div className="storage-panel">
		<Banner />
	</div>
);
