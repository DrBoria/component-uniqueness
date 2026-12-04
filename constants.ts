"use strict";

// The ONE vocabulary of the component report. Every word the tool says — a
// signal name, a verdict, a repair verb — is written here once and read back by
// the terminal report, the HTML page and the log, so "structure 0.80" in a
// message and the blue bar in the picture are the same thing. The engine
// (matcher, decision-maker) keeps its own numeric knobs; this file is only WORDS.

// The tool's own name and the ESLint plugin namespace it is published under. Both
// are words, not knobs: they are the prefix of every artifact and every rule id.
const TOOL = "component-uniqueness";
const PLUGIN = "md-code-components";

// ═══ 1. The five comparison signals ═════════════════════════════════════════
// Components are compared by their DOM structure + CSS, their behaviour (events),
// their accessibility profile, their framework profile (props / child components)
// and their name. Unlike entities, `name` IS a signal here: the engine weights it.
const SIGNAL = Object.freeze({
	Structure: "structure",
	Styles: "styles",
	Behavior: "behavior",
	A11y: "a11y",
	Framework: "framework",
	Name: "name",
});

const SIGNAL_ORDER = Object.freeze([
	SIGNAL.Structure,
	SIGNAL.Styles,
	SIGNAL.Behavior,
	SIGNAL.A11y,
	SIGNAL.Framework,
	SIGNAL.Name,
]);

// ═══ 2. Severity tiers ══════════════════════════════════════════════════════
// The TIER IS the ESLint severity word: thresholds.error / thresholds.warn, the
// ESLint rule maps error → severity 2 and warn → severity 1, badges say
// Error (red) / Warning (yellow).
const TIER = Object.freeze({
	Error: "error",
	Warn: "warn",
});

const TIER_ORDER = Object.freeze([TIER.Error, TIER.Warn]);

// The config dictionary: what each `thresholds` key means. Unknown/old keys are
// rejected against THIS table.
const THRESHOLD_KEY_MEANINGS = Object.freeze({
	[TIER.Error]: "minimum confidence for an ERROR finding — a copied component (severity 2)",
	[TIER.Warn]: "minimum confidence for a WARN finding — a warn-tier component worth reviewing (severity 1)",
});

// ═══ 3. Kinds of finding ════════════════════════════════════════════════════
// A KIND names WHAT the finding is (geometry): `duplicate` (the same shape),
// `part` (a copied fragment), `missing`, `rawhtml`, `dropped`. HOW LOUD it is is
// the TIER (`error` / `warn`) the thresholds decide — a separate axis.
const KIND = Object.freeze({
	Duplicate: "duplicate",
	Missing: "missing",
	RawHtml: "rawhtml",
	Part: "part",
	Dropped: "dropped",
});

const KIND_LIST = Object.freeze([KIND.Duplicate, KIND.Missing, KIND.RawHtml, KIND.Part, KIND.Dropped]);

// ═══ 3b. Severity of each finding KIND ══════════════════════════════════════
// A KIND says WHAT the finding is; SEVERITY says HOW LOUD. A copied component
// (duplicate / part) is an ERROR; a recommendation (missing / raw HTML) is a
// WARNING.
const KIND_SEVERITY = Object.freeze({
	[KIND.Duplicate]: TIER.Error,
	[KIND.Missing]: TIER.Warn,
	[KIND.RawHtml]: TIER.Warn,
	[KIND.Part]: TIER.Error,
	[KIND.Dropped]: "off",
});

/** The ESLint severity ("error" / "warn" / "off") of a finding kind. */
const severityOf = (kind) => KIND_SEVERITY[kind] ?? TIER.Warn;

// ═══ 4. Sentence codes — the only source of any verdict/message ═════════════
const CODE = Object.freeze({
	Duplicate: "duplicate",
	Missing: "missing",
	RawHtml: "rawHtml",
	Part: "part",
	FilteredOut: "filteredOut",
	Confidence: "confidence",
	Headline: "headline",
});

const WARN_PREFIX = `[${TOOL}] `;

// ═══ 5. Sides of a comparison ═══════════════════════════════════════════════
// Components compare an app (local) component against a canonical one.
const SIDE = Object.freeze({
	App: "app",
	Canon: "canon",
});

// ═══ 6. Per-row annotation state (the diff gutter) ══════════════════════════
const MARK = Object.freeze({
	Same: "same",
	Differs: "differs",
});

// ═══ 7. Actions a repair can carry ══════════════════════════════════════════
const ACTION = Object.freeze({
	UseCanonical: "use-canonical",
	ExtractComponent: "extract-component",
	ReplaceRawHtml: "replace-raw-html",
	None: "none",
});

// ═══ 8. Tone of a "why" line ════════════════════════════════════════════════
const TONE = Object.freeze({
	Agree: "agree",
	Disagree: "disagree",
	Veto: "veto",
	Off: "off",
});

// ═══ 9. Gates that stop a verdict ═══════════════════════════════════════════
// A gate is a reason a high score stops short of a tier. The names travel to the
// report, so they are frozen values, not free strings.
const VETO = Object.freeze({
	// The pair matched, but with too FEW DOM pieces: one or two repeating
	// matched elements can never make a duplicate (or even a warn-tier finding).
	ThinEvidence: "thinEvidence",
	// A component of two real DOM elements is too small a thing to call a copy
	// of another component, whatever the score says.
	SmallDom: "smallDom",
});

// The DUPLICATE tier may not be reached with a thin-evidence pair or a tiny DOM;
// the SIMILAR tier only requires real evidence mass. SmallDom therefore guards
// COMPONENT copies only: partial candidates (a raw element suggestion, a part)
// are not whole components and may still surface as a similarity recommendation.
const DUPLICATE_GATES = Object.freeze([VETO.SmallDom, VETO.ThinEvidence]);
const SIMILAR_GATES = Object.freeze([VETO.ThinEvidence]);

// ═══ 10. Gate limits ════════════════════════════════════════════════════════
const GATE_LIMITS = Object.freeze({
	// Evidence MASS a pair must accumulate before any verdict at all: three
	// independent matched DOM pieces. (One or two are never enough.)
	MIN_EVIDENCE_PIECES: 3,
	// A component needs at least this many REAL DOM nodes (≤2 is too small):
	// wrappers and text nodes do not count.
	MIN_SIGNIFICANT_DOM_NODES: 3,
	// How much of a matched DOM piece a REPEAT of the same form keeps: the k-th
	// identical adjacent node is worth `RUN_DECAY^k` of the first, so a pile of
	// five identical nodes is one habit, not five pieces.
	RUN_DECAY: 0.5,
});

// ═══ 11. Identity and artifacts ═════════════════════════════════════════════
// The rule's published names and the two files a run writes. `rule.ts`,
// `index/workflow.ts` and `index/worker.ts` read them; nothing spells them twice.
const RULE_ID = `${PLUGIN}/${TOOL}`;
const INDEX_FILE = "components.sqlite";
const CATALOG_FILE = "component-catalog.json";

// Where the index lives: a cache folder inside the linted project.
const INDEX_DIR = `node_modules/.cache/md-code/${TOOL}`;

// Where the catalog and the page go: one folder at the project root.
const REPORTS_DIR = "reports";

// The width of every hash this tool writes (a per-row fingerprint and the tool
// fingerprint alike), and the folders the code hash of the tool's own build
// never descends into. Both are storage decisions of THIS tool and are handed to
// `@md-code/utils/hash` and `@md-code/utils/hash/node` as arguments.
const HASH_CHARS = 16;
const CODE_SKIP_DIRS: readonly string[] = Object.freeze(["node_modules", "dist", "build", "out", "coverage"]);

// The entry script this package treats as "the CLI" (a rule may block its own
// thread only there), the probe file the ignore question is asked about, and the
// `files` pattern that matches every path — the floor that turns "no config"
// into "an ignore pattern matched". All three are read by `corpus.ts`.
const ESLINT_SCRIPT = "eslint.js";
const PROBE_FILE = "probe.ts";
const ANY_PATH = "**";

// The folders ESLint itself never lints — the scope walk skips them by name,
// before any config call — and the file suffix list that keeps every file the
// walk meets (an empty suffix matches every name). Read by `corpus.ts`.
const SCOPE_SKIP_DIRS: readonly string[] = Object.freeze(["node_modules", ".git"]);
const SCOPE_FILE_SUFFIXES: readonly string[] = Object.freeze([""]);


// The columns of the profile table, their alignment and the total row's label:
// the words of THIS report, handed to the shared profiler at render time.
const PROFILE_TABLE = Object.freeze({
	headers: ["phase", "files", "MB read", "time", "heap peak", "rows"] as const,
	align: ["left", "right", "right", "right", "right", "right"] as const,
	totalLabel: "total",
});

// ═══ 11b. Index states ══════════════════════════════════════════════════════
// What the build writes into `meta.state`, what `ensure` answers the rule, and
// the word for "there is no row at all". Store keeps the string; every reader
// and writer names it through this table.
const INDEX_STATES = ["building", "ready", "failed"] as const;
type IndexState = (typeof INDEX_STATES)[number];
type EnsureState = IndexState;
const STATE_COLD = "cold";
const [STATE_BUILDING, STATE_READY, STATE_FAILED] = INDEX_STATES;
const STATE = Object.freeze({
	Building: STATE_BUILDING,
	Ready: STATE_READY,
	Failed: STATE_FAILED,
	Cold: STATE_COLD,
} as const);
const isIndexState = (value: string): value is IndexState => INDEX_STATES.includes(value as IndexState);

// ═══ 12. Supported option vocabularies ══════════════════════════════════════
// The schema enumerates these and the resolvers validate against the same list,
// so a value is accepted by a rule and parsed by a playground, or by neither.
const SUPPORTED_FRAMEWORKS = Object.freeze(["react", "angular", "vue"]);
const SUPPORTED_STYLE_SYSTEMS = Object.freeze(["tailwind", "scss", "styled-components"]);

// ═══ 13. Storage limits ═════════════════════════════════════════════════════
// SQLite's bound-parameter cap is real, so `IN (…)` lists are chunked; this is
// the one chunk size every query in `index/store.ts` uses.
const QUERY_LIMITS = Object.freeze({
	PARAM_BATCH: 400,
});

// ═══ 14. Report limits ══════════════════════════════════════════════════════
// How close the runner-up may be for a second finding on the same line: the gap
// is a confidence delta, so this is "both are the same tier".
const REPORT_LIMITS = Object.freeze({
	CANON_TIE: 0.05,
});

export { SIGNAL, SIGNAL_ORDER, TIER, TIER_ORDER, THRESHOLD_KEY_MEANINGS, KIND, KIND_LIST, KIND_SEVERITY, severityOf, CODE, WARN_PREFIX, SIDE, MARK, ACTION, TONE, VETO, DUPLICATE_GATES, SIMILAR_GATES, GATE_LIMITS, TOOL, PLUGIN, RULE_ID, INDEX_FILE, CATALOG_FILE, INDEX_DIR, REPORTS_DIR, HASH_CHARS, CODE_SKIP_DIRS, ESLINT_SCRIPT, PROBE_FILE, ANY_PATH, PROFILE_TABLE, INDEX_STATES, STATE_COLD, STATE, isIndexState, SUPPORTED_FRAMEWORKS, SUPPORTED_STYLE_SYSTEMS, QUERY_LIMITS, REPORT_LIMITS, SCOPE_FILE_SUFFIXES, SCOPE_SKIP_DIRS };

export type { EnsureState, IndexState };
