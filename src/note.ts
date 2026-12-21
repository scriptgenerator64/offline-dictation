import { type App, type Editor, getFrontMatterInfo, MarkdownView, normalizePath, Notice, type TFile } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import { fit } from './segmenter.ts';

/** Where a transcript goes. Decided when the recording stops, as the user may move on while it finishes. */
export interface Target {
	file: TFile | null;
	editor: Editor | undefined;
}

/** Parts of Obsidian that have no public API. */
type Internals = App & {
	internalPlugins: { getEnabledPluginById(id: 'daily-notes'): { getDailyNote(): Promise<TFile | null> } | null };
};

export function currentTarget({ workspace }: App): Target {
	// A click in the sidebar does not change which note the user is in.
	const recent = workspace.getMostRecentLeaf()?.view;
	const active = workspace.activeEditor ?? (recent instanceof MarkdownView ? recent : null);
	const reading = active instanceof MarkdownView && active.getMode() === 'preview';
	return { file: active?.file ?? null, editor: reading ? undefined : active?.editor };
}

/** Inserts at the cursor, wherever it is when the text is ready, like a paste. Or at the end, once the note is no longer being edited. */
export async function insert(app: App, { file, editor }: Target, text: string): Promise<void> {
	const now = currentTarget(app);
	if (editor && now.editor === editor && now.file === file) return write(editor, text);
	// Only a note takes text at its end: a Canvas card's editor, for one, belongs to a .canvas file of JSON.
	const note = file?.extension === 'md' ? file : await otherNote(app);
	await app.vault.process(note, (content) => (content.trim() ? `${content.trimEnd()}\n\n${text}\n` : `${text}\n`));
	if (note !== file) await show(app, note).catch(() => {}); // The text is in: a failure here must not add it again.
}

/** Inserts at the cursor, after any selected text, and puts the cursor after the text. */
function write(editor: Editor, text: string): void {
	// A table cell has an editor of its own while it's edited, and text written into the note under it would be lost.
	const { activeCM: cell, cm } = editor as Editor & { activeCM?: EditorView; cm?: EditorView };
	if (cell && cell !== cm) return writeCell(cell, text);
	const content = editor.getValue();
	const start = getFrontMatterInfo(content).contentStart;
	// Never into the note's properties: text there would break them, so it goes just below.
	const from = Math.max(editor.posToOffset(editor.getCursor('to')), start);
	const line = content.slice(content.lastIndexOf('\n', from - 1) + 1, from);
	// A note of properties alone may end on their closing line. Then the text starts the next one.
	const fence = from === start && line ? '\n' : '';
	const { added, cursor } = fit(fence ? '' : line, content.slice(from).split('\n', 1)[0]!, text);
	editor.replaceRange(fence + added, editor.offsetToPos(from));
	editor.setCursor(editor.offsetToPos(from + fence.length + cursor));
}

/** In a cell the text never gets a line of its own: a line break would end the table's row. */
function writeCell(cell: EditorView, text: string): void {
	const { doc, selection } = cell.state;
	const { to } = selection.main;
	const { added, cursor } = fit(doc.sliceString(0, to) || ' ', doc.sliceString(to), text);
	cell.dispatch({ changes: { from: to, insert: added }, selection: { anchor: to + cursor } });
}

/** With no note open, the text goes into today's daily note, or into a new note if daily notes are turned off. */
async function otherNote(app: App): Promise<TFile> {
	const daily = await (app as Internals).internalPlugins.getEnabledPluginById('daily-notes')?.getDailyNote();
	return daily ?? (await app.vault.create(freePath(app), ''));
}

/**
 * Opens the note the text went into, with the cursor after the text, as after a paste. In a tab of its own, not over
 * what the user has open, such as a PDF. Once: more would pile up tabs of one note.
 */
async function show(app: App, note: TFile): Promise<void> {
	// A tab not opened since Obsidian started has no view yet, but its state names the file.
	const open = app.workspace.getLeavesOfType('markdown').some((leaf) => leaf.getViewState().state?.file === note.path);
	if (open) return void new Notice(`Added to ${note.basename}.`); // Its tab may be behind what the user is looking at.
	const leaf = app.workspace.getLeaf('tab');
	await leaf.openFile(note);
	const { view } = leaf;
	if (view instanceof MarkdownView) view.editor.setCursor(view.editor.offsetToPos(view.editor.getValue().trimEnd().length));
}

function freePath({ fileManager, vault }: App): string {
	const name = `${fileManager.getNewFileParent('').path}/Dictation`;
	let path = normalizePath(`${name}.md`);
	for (let i = 1; vault.getAbstractFileByPath(path); i++) path = normalizePath(`${name} ${i}.md`);
	return path;
}
