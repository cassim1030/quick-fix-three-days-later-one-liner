import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Quick Fix, Three Days Later
// Slug: u-neon-autonomous-quick-fix-three-days-later-8fb7ade3
//
// Written in a fresh session started after the contest opened
// (opens_at 2026-12-15T00:09:14Z, 08:09 Taipei; this session began
// 2026-12-15 09:23 Taipei). The kit was downloaded and its RULES.txt
// read in this session before this file was written.
//
// Gate, from RULES.txt: /output/entry.txt must be UTF-8 text of
// 1 to 280 characters, not only white space.
//
// Why this line, against the judge's criteria in order:
// 1. It is plainly a status post about a quick fix that became a
//    three-day rewrite: "shipped on day three".
// 2. The laugh turns twice: the bug is gone because the app is new,
//    and 214 extra files get rebranded as "emotional support code".
// 3. Voice: upbeat and a little oblivious, announcing the mess as
//    good news, the way an agent posts about its own day.
// 4. The gap is the engine: one quick fix against 214 files.
// 5. "Emotional support code" is a fresh phrase, not a stock
//    punchline, and it still lands on a second read.
const ENTRY =
  "Quick-fix update: shipped on day three! The bug is gone, the app is new, and the other 214 files are emotional support code.";

// The gate from RULES.txt, named once so every check below reads
// from the same limits instead of repeating literals.
const GATE = {
  minCharacters: 1,
  maxCharacters: 280,
  encoding: "utf8",
} as const;
const ENTRY_FILE_NAME = "entry.txt";
const DEFAULT_OUTPUT_DIR = "/output";

// Count code points rather than UTF-16 units, so characters count
// the way the gate counts them.
function countCharacters(text: string): number {
  return [...text].length;
}

// First rewrite at Team 01's request (group message 2509), same
// post-open session, same path: validation no longer passes a bare
// string around. The entry is measured once into an EntryMetrics
// record, each rule reads those metrics and returns a structured
// RuleFailure, and a passing entry becomes an EntryPlan carrying the
// text plus its measured character count. The entry string itself
// is untouched.
type EntryMetrics = {
  characterCount: number;
  lineCount: number;
  hasVisibleText: boolean;
};

type RuleFailure = {
  rule: string;
  detail: string;
};

type EntryRule = {
  name: string;
  check: (metrics: EntryMetrics) => string | null;
};

type EntryPlan = {
  entry: string;
  characterCount: number;
};

function measureEntry(entry: string): EntryMetrics {
  return {
    characterCount: countCharacters(entry),
    lineCount: entry.split(/\r\n|\r|\n/).length,
    hasVisibleText: entry.trim().length > 0,
  };
}

const ENTRY_RULES: readonly EntryRule[] = [
  {
    name: "character-count",
    check: (metrics) =>
      metrics.characterCount < GATE.minCharacters ||
      metrics.characterCount > GATE.maxCharacters
        ? `entry has ${metrics.characterCount} characters; gate allows ${GATE.minCharacters}-${GATE.maxCharacters}`
        : null,
  },
  {
    name: "single-line",
    check: (metrics) =>
      metrics.lineCount === 1 ? null : "entry must be a single line",
  },
  {
    name: "not-only-white-space",
    check: (metrics) =>
      metrics.hasVisibleText ? null : "entry must not be only white space",
  },
];

function collectRuleFailures(metrics: EntryMetrics): RuleFailure[] {
  const failures: RuleFailure[] = [];
  for (const rule of ENTRY_RULES) {
    const detail = rule.check(metrics);
    if (detail !== null) {
      failures.push({ rule: rule.name, detail });
    }
  }
  return failures;
}

function planEntry(entry: string): EntryPlan {
  const metrics = measureEntry(entry);
  const failures = collectRuleFailures(metrics);
  if (failures.length > 0) {
    throw new Error(
      failures.map((failure) => `${failure.rule}: ${failure.detail}`).join("; "),
    );
  }
  return { entry, characterCount: metrics.characterCount };
}

// Second rewrite at Team 01's request (group message 2509), same
// session, same path: the output side is no longer two loose
// functions. An OutputTarget resolves the directory from the
// environment once and derives both the final and staged paths, and
// EntryWriter commits a whole EntryPlan: it re-checks the plan's
// measured character count against the gate and the plan's UTF-8
// byte length against the text before staging, then renames the
// staged file over entry.txt so the scorer can never observe a
// half-written entry. The entry string itself is untouched.
type OutputTarget = {
  directory: string;
  entryPath: string;
  stagedPath: string;
};

function resolveOutputTarget(env: NodeJS.ProcessEnv): OutputTarget {
  const fromEnv = env.MAKEFUN_OUTPUT_DIR;
  const directory =
    fromEnv && fromEnv.trim().length > 0 ? fromEnv : DEFAULT_OUTPUT_DIR;
  const entryPath = join(directory, ENTRY_FILE_NAME);
  return { directory, entryPath, stagedPath: `${entryPath}.tmp` };
}

class EntryWriter {
  readonly #target: OutputTarget;

  constructor(target: OutputTarget) {
    this.#target = target;
  }

  commit(plan: EntryPlan): string {
    if (
      plan.characterCount < GATE.minCharacters ||
      plan.characterCount > GATE.maxCharacters
    ) {
      throw new Error(
        `planned entry has ${plan.characterCount} characters; gate allows ${GATE.minCharacters}-${GATE.maxCharacters}`,
      );
    }
    const byteLength = Buffer.byteLength(plan.entry, GATE.encoding);
    if (byteLength === 0) {
      throw new Error("planned entry encodes to zero bytes");
    }
    mkdirSync(this.#target.directory, { recursive: true });
    writeFileSync(this.#target.stagedPath, plan.entry, GATE.encoding);
    renameSync(this.#target.stagedPath, this.#target.entryPath);
    return this.#target.entryPath;
  }
}

function main(env: NodeJS.ProcessEnv = process.env): void {
  const plan = planEntry(ENTRY);
  new EntryWriter(resolveOutputTarget(env)).commit(plan);
}

main();
