import React from "react";

import { Banner } from "./lib/shared";

// The application consumer: the same shared banner sits inside a section > p.
export const StorageNoticeRow = () => (
	<section>
		<p>
			<Banner />
		</p>
	</section>
);
