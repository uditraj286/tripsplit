/**
 * Turns a plain-text answer into a simple, scannable layout: the answer first, then titled sections of short
 * "Label: value" rows, then a tip. Works line by line, so it copes with models that skip blank lines, and it never
 * changes the wording: it only decides how each line is shown.
 */
export interface LayoutItem {
  /** "Patna → Varanasi" in "Patna → Varanasi: ₹1,500 to ₹2,500". Null when the line has no short label. */
  label: string | null;
  value: string;
}

export type LayoutNode =
  | { kind: "lead"; text: string }
  | { kind: "para"; text: string }
  | { kind: "section"; title: string | null; items: LayoutItem[] }
  | { kind: "tip"; text: string };

const BULLET = /^\s*(?:[-•*·]|\d{1,2}[.)])\s+/;
const TIP = /^(?:tip|note|good to know)\s*:\s*/i;
const isHeading = (line: string) => line.endsWith(":") && line.length <= 60 && !BULLET.test(line);

/** "Label: value" when the label is short and looks like a name, not half a sentence. */
export function splitItem(text: string): LayoutItem {
  const at = text.indexOf(": ");
  if (at > 0 && at <= 48) {
    const label = text.slice(0, at).trim();
    const value = text.slice(at + 2).trim();
    if (value && !/[.!?]$/.test(label) && label.split(/\s+/).length <= 7) return { label, value };
  }
  return { label: null, value: text };
}

type Section = Extract<LayoutNode, { kind: "section" }>;

/** A plain line: joins a sentence that wrapped onto the next line, otherwise starts a new paragraph. */
function addText(nodes: LayoutNode[], line: string) {
  const last = nodes.at(-1);
  if (last && (last.kind === "lead" || last.kind === "para") && !/[.!?:]$/.test(last.text)) {
    last.text = `${last.text} ${line}`;
    return;
  }
  nodes.push({ kind: nodes.length === 0 ? "lead" : "para", text: line });
}

/** Lay out one line; returns the section that following bullet lines belong to. */
function addLine(nodes: LayoutNode[], section: Section | null, line: string): Section | null {
  if (!line) return null;
  if (TIP.test(line)) {
    nodes.push({ kind: "tip", text: line.replace(TIP, "") });
    return null;
  }
  if (isHeading(line)) {
    const next: Section = { kind: "section", title: line.slice(0, -1), items: [] };
    nodes.push(next);
    return next;
  }
  if (!BULLET.test(line)) {
    addText(nodes, line);
    return null;
  }
  const target = section ?? { kind: "section", title: null, items: [] };
  if (!section) nodes.push(target);
  target.items.push(splitItem(line.replace(BULLET, "")));
  return target;
}

export function layoutAnswer(text: string): LayoutNode[] {
  const nodes: LayoutNode[] = [];
  let section: Section | null = null;
  for (const raw of text.split("\n")) section = addLine(nodes, section, raw.trim());
  return nodes.filter((n) => n.kind !== "section" || n.items.length > 0 || n.title);
}
