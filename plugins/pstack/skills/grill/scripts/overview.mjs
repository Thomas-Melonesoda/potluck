#!/usr/bin/env node
// potluck: the project overview (design rows R2 and R4), generated from the
// sources grill writes, so a person can read in one page what the project is,
// how far along it is, and what is left.
//
//   node overview.mjs [--root <dir>]            print the overview
//   node overview.mjs [--root <dir>] --write    write docs/overview.md
//   node overview.mjs [--root <dir>] --check    exit 1 if docs/overview.md is stale
//   node overview.mjs [--root <dir>] --brief [--since <git ref>]
//                                               the short form for a reply at the end
//                                               of a stage (row R8): the progress line,
//                                               the items met since <ref>, and where the
//                                               full overview is; exit 1 if it is stale,
//                                               exit 2 if <ref> is not a commit
//
// Sources (row R1): docs/features/*.md, GLOSSARY.md, CONSTRAINTS.md,
// docs/adr/*.md, docs/rulings.md, and the README's title and first paragraph
// for what the project is. A project without feature files needs no overview. A feature's "Done when" items are
// checkboxes; an item counts as met only when it is ticked and names its proof
// on the same line ("Proof: <test, command, or verification note>"). A tick
// without proof is an error, so progress is never just an agent's word.
//
// The overview is read-only: its header names the hash of the sources it was
// built from, and --check (which the quality floor check runs) fails when the sources
// changed and the overview was not regenerated, or when a tick has no proof.
// Exit 0 ok (or no feature files and no overview), 1 stale or invalid, 2 usage.
//
// The headings follow the sources' language (row R9): Chinese when the sources
// hold at least as many Han characters as Latin words, counted outside code
// blocks and spans, link targets, and URLs; English otherwise. The title names the
// project (row R10): the README's "# " title, else the name in package.json,
// else pyproject.toml's, else the origin remote's repository, else the folder.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const OUT = "docs/overview.md";
const SELF = fileURLToPath(import.meta.url);
const FEATURE_FILE = /\.(md|markdown)$/i;

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8").replace(/^\uFEFF/, "").replaceAll("\r\n", "\n") : null);
// Hidden files (such as Finder's .DS_Store) and a README.md index are not
// features and are skipped.
const skipped = (name) => name.startsWith(".") || /^readme\.(md|markdown)$/i.test(name);
const mdFiles = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && FEATURE_FILE.test(e.name) && !skipped(e.name)).map((e) => e.name).sort() : []);
// Anything else in docs/features/: a folder or a file the overview cannot read.
const strays = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => !skipped(e.name) && !(e.isFile() && FEATURE_FILE.test(e.name))).map((e) => e.name).sort() : []);
// The README's title and first plain paragraph: what the overview shows, and
// all of the README it is built from, so a typo fix elsewhere leaves it current.
export function readmeIntro(text) {
  const name = text.split("\n").find((l) => l.startsWith("# "))?.slice(2).trim() ?? "";
  // Headings, badges, HTML, quotes, images, and a language switcher such as
  // "**English** | [中文](README.zh-CN.md)" are not the project's description.
  const about = text.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^[#[<>!]/.test(p) && !/^\*\*[^*\n]+\*\*\s*\|/.test(p)) ?? "";
  return { name, about };
}
// Markdown-safe table cells and link targets.
const cell = (text) => text.replaceAll("|", "\\|");
const target = (path) => (/[\s()<>]/.test(path) ? `<${path}>` : path);

// The project's name when the README gives none. The origin remote comes
// before the folder because a worktree or a CI checkout can sit in a folder of
// any name, which would make --check fail there.
const git = (root, args) => {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  } catch {
    return "";
  }
};
// A package.json that does not parse names nothing, so the next source is tried.
const packageName = (root) => {
  try {
    return JSON.parse(read(join(root, "package.json")) ?? "null")?.name;
  } catch {
    return undefined;
  }
};
export function fallbackName(root) {
  const name = packageName(root);
  if (typeof name === "string" && name.trim()) return name.trim();
  const pyproject = read(join(root, "pyproject.toml"));
  if (pyproject) {
    let section = "";
    for (const line of pyproject.split("\n")) {
      const head = /^\s*\[([^\]]+)\]\s*$/.exec(line);
      if (head) section = head[1].trim();
      const m = /^\s*name\s*=\s*["']([^"']+)["']/.exec(line);
      if (m && (section === "project" || section === "tool.poetry")) return m[1].trim();
    }
  }
  const remote = git(root, ["remote", "get-url", "origin"]);
  const repo = /([^/:]+?)(?:\.git)?\/?$/.exec(remote)?.[1];
  if (repo) return repo;
  return basename(git(root, ["rev-parse", "--show-toplevel"]) || root);
}

// Row R9: which language the fixed words of the overview are in.
export function language(texts) {
  const prose = texts.join("\n").replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, " ").replace(/`[^`\n]*`/g, " ").replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, " ");
  const han = (prose.match(/\p{Script=Han}/gu) ?? []).length;
  const latin = (prose.match(/[A-Za-z]+/g) ?? []).length;
  return han > 0 && han >= latin ? "zh" : "en";
}

const WORDS = {
  en: {
    title: (name) => (name ? `${name}: overview` : "Project overview"),
    progress: (n, met, total) => `${n} feature${n === 1 ? "" : "s"}; ${met} of ${total} done conditions met with proof.`,
    header: "| Feature | For | Met | Open |",
    ratio: (done, all) => `${done} of ${all}`,
    proof: (p) => ` (proof: ${p})`,
    quality: "Quality bar",
    floor: (n) => `the floor, plus ${n} enforced rule${n === 1 ? "" : "s"}.`,
    checkedBy: (by) => ` (checked by ${by})`,
    decisions: "Decisions",
    rulings: "Rulings",
    rulingsLine: "The user's own decisions, in their words: [docs/rulings.md](rulings.md).",
    terms: "Terms",
    seeGlossary: "See [GLOSSARY.md](../GLOSSARY.md).",
    newlyMet: (ref) => `Met since ${ref}:`,
    noneMet: (ref) => `No done condition met since ${ref}.`,
    full: (path) => `Full overview: ${path} (say "show me the overview" to see it).`,
  },
  zh: {
    title: (name) => (name ? `${name} 项目总览` : "项目总览"),
    progress: (n, met, total) => `${n} 个功能；${total} 个完成条件里有 ${met} 个已经有证据。`,
    header: "| 功能 | 给谁用 | 已完成 | 未完成 |",
    ratio: (done, all) => `${done} / ${all}`,
    proof: (p) => `（证据：${p}）`,
    quality: "质量线",
    floor: (n) => `底线，加上 ${n} 条检查执行的规则。`,
    checkedBy: (by) => `（由 ${by} 检查）`,
    decisions: "决定",
    rulings: "你的裁定",
    rulingsLine: "你自己做的决定，用你的原话：[docs/rulings.md](rulings.md)。",
    terms: "术语",
    seeGlossary: "见 [GLOSSARY.md](../GLOSSARY.md)。",
    newlyMet: (ref) => `自 ${ref} 以来新完成的条件：`,
    noneMet: (ref) => `自 ${ref} 以来没有新完成的条件。`,
    full: (path) => `全文在 ${path}，说"看总览"可以看全文。`,
  },
};

export function sources(root) {
  const files = [
    ...mdFiles(join(root, "docs/features")).map((f) => `docs/features/${f}`),
    "README.md",
    "GLOSSARY.md",
    "CONSTRAINTS.md",
    ...mdFiles(join(root, "docs/adr")).map((f) => `docs/adr/${f}`),
    "docs/rulings.md",
  ];
  return files
    .map((rel) => {
      const text = read(join(root, rel));
      if (rel !== "README.md" || text === null) return { rel, text };
      const { name, about } = readmeIntro(text);
      return { rel, text: `${name}\n${about}` };
    })
    .filter((s) => s.text !== null);
}

const sourceHash = (list) => {
  const h = createHash("sha256");
  for (const { rel, text } of list) h.update(`${rel}\0${text}\0`);
  return h.digest("hex").slice(0, 16);
};

// One feature file: its title, first paragraph, "For:" line, and Done when items.
export function feature(rel, text) {
  const lines = text.split("\n");
  const titleAt = lines.findIndex((l) => l.startsWith("# "));
  const title = titleAt >= 0 ? lines[titleAt].slice(2).trim() : basename(rel).replace(FEATURE_FILE, "");
  // Summary and audience come only from the part before the first section.
  const firstSection = lines.findIndex((l, i) => i > titleAt && l.startsWith("## "));
  const intro = lines.slice(titleAt + 1, firstSection < 0 ? lines.length : firstSection).join("\n");
  const summary = intro.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^(\*\*)?For:/i.test(p)) ?? "";
  const forWhom = /^(?:\*\*)?For:(?:\*\*)?\s*(.+)$/im.exec(intro)?.[1]?.trim() ?? "";
  const start = lines.findIndex((l) => /^##\s+Done when:?\s*$/i.test(l));
  const items = [];
  const problems = [];
  if (start < 0) problems.push(`${rel}: no "## Done when" section`);
  else {
    for (let i = start + 1; i < lines.length && !lines[i].startsWith("## "); i++) {
      const m = /^\s*(?:[-*+]|\d+[.)])\s+\[( |x|X)\]\s+(.*)$/.exec(lines[i]);
      if (!m) {
        if (/^\s*(?:[-*+]|\d+[.)])\s+\S/.test(lines[i])) problems.push(`${rel}:${i + 1}: a Done when item must be a checkbox ("- [ ] ...")`);
        continue;
      }
      const done = m[1] !== " ";
      const proof = /\bProof:\s*(\S.*)$/i.exec(m[2]);
      const what = (proof ? m[2].slice(0, proof.index) : m[2]).trim().replace(/[\s.;,]+$/, "");
      if (done && !proof) problems.push(`${rel}:${i + 1}: ticked without proof; add "Proof: <test, command, or verification note>" or untick it`);
      items.push({ what, done: done && Boolean(proof), proof: proof?.[1].trim() ?? null });
    }
    if (!items.length) problems.push(`${rel}: "## Done when" has no items`);
  }
  return { rel, title, summary, forWhom, items, problems };
}

const tableRows = (text, heading) => {
  const section = text.split(/^## /m).find((s) => s.toLowerCase().startsWith(heading));
  if (!section) return [];
  return section.split("\n").filter((l) => /^\|/.test(l) && !/^\|\s*:?-/.test(l)).slice(1);
};
// A table row's cells, split on unescaped pipes, empty cells kept.
const cells = (row) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim());

export function build(root) {
  const list = sources(root);
  const features = list.filter((s) => s.rel.startsWith("docs/features/")).map((s) => feature(s.rel, s.text));
  const w = WORDS[language(list.filter((s) => s.rel !== "README.md").map((s) => s.text))];
  // The overview belongs to a project that keeps feature files. Other sources
  // alone (a CONSTRAINTS.md, an ADR) do not call for one.
  const stray = strays(join(root, "docs/features")).map((n) => `docs/features/${n}: put each feature in its own .md file directly in docs/features/`);
  if (!features.length) return { text: null, problems: stray };
  const problems = [...features.flatMap((f) => f.problems), ...stray];
  const met = features.reduce((n, f) => n + f.items.filter((i) => i.done).length, 0);
  const total = features.reduce((n, f) => n + f.items.length, 0);
  const out = [];
  const readme = list.find((s) => s.rel === "README.md");
  // The stored text is the title, a newline, then the paragraph, which may
  // itself span lines.
  const cut = readme ? readme.text.indexOf("\n") : -1;
  const readmeName = readme ? readme.text.slice(0, cut) : "";
  const about = readme ? readme.text.slice(cut + 1) : "";
  // A name found elsewhere joins the hash, so renaming the package makes the
  // overview stale; a README title is already in it.
  const name = readmeName || fallbackName(root);
  const hashed = readmeName ? list : [...list, { rel: "(name)", text: name }];
  out.push(`<!-- Generated by potluck's grill/scripts/overview.mjs from the project's sources; do not edit. Regenerate with --write. sources: ${sourceHash(hashed)} -->`);
  out.push("", `# ${w.title(name)}`, "");
  if (about) out.push(about, "");
  out.push(w.progress(features.length, met, total), "");
  if (features.length) {
    out.push(w.header, "| --- | --- | --- | --- |");
    for (const f of features) {
      const done = f.items.filter((i) => i.done).length;
      out.push(`| [${cell(f.title)}](${target(`features/${basename(f.rel)}`)}) | ${cell(f.forWhom) || "-"} | ${w.ratio(done, f.items.length)} | ${f.items.length - done} |`);
    }
    out.push("");
    for (const f of features) {
      out.push(`## ${f.title}`, "");
      if (f.summary) out.push(f.summary, "");
      for (const i of f.items) out.push(i.done ? `- [x] ${i.what}${w.proof(i.proof)}` : `- [ ] ${i.what}`);
      out.push("");
    }
  }
  const constraints = list.find((s) => s.rel === "CONSTRAINTS.md");
  if (constraints) {
    const rows = tableRows(constraints.text, "enforced");
    out.push(`## ${w.quality}`, "", `[CONSTRAINTS.md](../CONSTRAINTS.md): ${w.floor(rows.length)}`, "");
    for (const row of rows) {
      const c = cells(row);
      if (c.length >= 3) out.push(`- ${c[0]}: ${c[1]}${w.checkedBy(c[2])}`);
    }
    if (rows.length) out.push("");
  }
  const adrs = list.filter((s) => s.rel.startsWith("docs/adr/"));
  if (adrs.length) {
    out.push(`## ${w.decisions}`, "");
    for (const a of adrs) out.push(`- [${a.text.split("\n").find((l) => l.startsWith("# "))?.slice(2).trim() ?? basename(a.rel)}](${target(`adr/${basename(a.rel)}`)})`);
    out.push("");
  }
  const rulings = list.find((s) => s.rel === "docs/rulings.md");
  if (rulings) out.push(`## ${w.rulings}`, "", w.rulingsLine, "");
  const glossary = list.find((s) => s.rel === "GLOSSARY.md");
  if (glossary) {
    const terms = [...glossary.text.matchAll(/^\*\*([^*]+)\*\*:/gm)].map((m) => m[1].trim());
    out.push(`## ${w.terms}`, "", terms.length ? terms.join(", ") : w.seeGlossary, "");
  }
  return { text: `${out.join("\n").replace(/\n+$/, "")}\n`, problems, words: w, progress: w.progress(features.length, met, total), features };
}

// Row R8: the items met now that were not met at <ref>, read from git.
export function metSince(root, features, ref) {
  const met = [];
  for (const f of features) {
    const before = git(root, ["show", `${ref}:${f.rel}`]);
    const was = new Set(before ? feature(f.rel, before.replaceAll("\r\n", "\n")).items.filter((i) => i.done).map((i) => i.what) : []);
    for (const i of f.items) if (i.done && !was.has(i.what)) met.push(`${f.title}: ${i.what}`);
  }
  return met;
}

export function brief(root, built, since) {
  const w = built.words;
  const out = [built.progress];
  if (since) {
    const met = metSince(root, built.features, since);
    if (met.length) out.push(w.newlyMet(since), ...met.map((m) => `- ${m}`));
    else out.push(w.noneMet(since));
  }
  out.push(w.full(OUT));
  return `${out.join("\n")}\n`;
}

export function main(argv) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { root: { type: "string" }, write: { type: "boolean" }, check: { type: "boolean" }, brief: { type: "boolean" }, since: { type: "string" } } }));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  if ([values.write, values.check, values.brief].filter(Boolean).length > 1) return process.stderr.write("use one of --write, --check, or --brief\n"), 2;
  if (values.since && !values.brief) return process.stderr.write("--since goes with --brief\n"), 2;
  const root = values.root ?? process.cwd();
  // A ref git cannot resolve would read every file as absent at <ref> and
  // report every ticked item as newly met, so it is an error, not an answer.
  if (values.since && (values.since.startsWith("-") || !git(root, ["rev-parse", "--verify", "--quiet", `${values.since}^{commit}`]))) {
    return process.stderr.write(`--since ${values.since} is not a commit in this repository\n`), 2;
  }
  const built = build(root);
  const { text, problems } = built;
  if (problems.length) {
    process.stderr.write(`${problems.join("\n")}\n`);
    return 1;
  }
  const path = join(root, OUT);
  if (values.brief) {
    if (text === null) return process.stdout.write("no feature files in docs/features/ yet, so no overview\n"), 0;
    // An unknown ref would make every ticked item look new, so it is a usage
    // error; --end-of-options keeps a ref that starts with "-" from being read
    // as a flag.
    if (values.since && !git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${values.since}^{commit}`]))
      return process.stderr.write(`--since ${values.since}: not a commit in ${root}\n`), 2;
    if (read(path) !== text) {
      process.stderr.write(`${OUT} is stale or missing; run node ${SELF} --write and commit it\n`);
      return 1;
    }
    process.stdout.write(brief(root, built, values.since));
    return 0;
  }
  if (values.check) {
    if (text === null) {
      if (!existsSync(path)) return 0;
      process.stderr.write(`${OUT} exists but docs/features/ has no feature files; delete ${OUT} or restore the features\n`);
      return 1;
    }
    if (read(path) !== text) {
      process.stderr.write(`${OUT} is stale or missing; run node ${SELF} --write and commit it\n`);
      return 1;
    }
    process.stdout.write(`ok: ${OUT} is current\n`);
    return 0;
  }
  if (text === null) return process.stdout.write("no feature files in docs/features/ yet, so no overview\n"), 0;
  if (values.write) {
    mkdirSync(join(root, "docs"), { recursive: true });
    writeFileSync(path, text);
    process.stdout.write(`write: ${OUT}\n`);
    return 0;
  }
  process.stdout.write(text);
  return 0;
}

if (process.argv[1]?.endsWith("overview.mjs")) process.exitCode = main(process.argv.slice(2));
