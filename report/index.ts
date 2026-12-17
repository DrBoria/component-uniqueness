"use strict";

// THE REPORT (cu's View): its matches, its group messages and its page. The
// ESLint frame and the console texts come from the shared plugin's `report/cli`
// and `report/html`; the React page UI lives beside this file under
// `report/user-report/src`.

export { groupMatches, groupsOfMatches, matchesOfDecisions } from "./match";
export { writePage } from "./page";
export type { GroupMatch, GroupRecord } from "./match";
export type { PageResult } from "./page";
