export interface ChecklistLine {
  lineIndex: number;
  checked: boolean;
  label: string;
}

const CHECKBOX_LINE_RE = /^(\s*[-*]\s+)\[([ xX])\](?:\s+(.*))?$/;

/** Extracts all Markdown `- [ ]` / `- [x]` checkbox lines from a note. */
export function parseChecklistLines(text: string): ChecklistLine[] {
  if (!text) return [];
  const lines = text.split('\n');
  const items: ChecklistLine[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const match = CHECKBOX_LINE_RE.exec(lines[index]);
    if (!match) continue;
    items.push({
      lineIndex: index,
      checked: match[2].toLowerCase() === 'x',
      label: (match[3] ?? '').trim(),
    });
  }

  return items;
}

/** Toggles `[ ]` <-> `[x]` on the given 0-based line index, preserving all other text. */
export function toggleChecklistLine(text: string, lineIndex: number): string {
  const lines = text.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return text;

  const match = CHECKBOX_LINE_RE.exec(lines[lineIndex]);
  if (!match) return text;

  const prefix = match[1];
  const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
  const suffix = match[3] !== undefined ? ` ${match[3]}` : '';
  lines[lineIndex] = `${prefix}[${nextMark}]${suffix}`;

  return lines.join('\n');
}

/** Appends a new unchecked `- [ ] ` line to the note. */
export function appendChecklistLine(text: string): string {
  if (!text) return '- [ ] ';
  return text.endsWith('\n') ? `${text}- [ ] ` : `${text}\n- [ ] `;
}
