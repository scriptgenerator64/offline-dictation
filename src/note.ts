import { type App, type Editor, getFrontMatterInfo, MarkdownView, normalizePath, Notice, type TFile } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import { t } from './i18n.ts';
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
	// The text is in: a failure from here must not add it again.
	if (note === file || !(await show(app, note).catch(() => false))) new Notice(t('addedTo', { note: note.basename }));
}

/** Inserts at the cursor, after any selected text, and puts the cursor after the text. */
function write(editor: Editor, text: string): void {
	// A table cell has an editor of its own while it's edited, and text written into the note under it would be lost.
	const { activeCM: cell, cm } = editor as Editor & { activeCM?: EditorView; cm?: EditorView };
	// If another plugin replaced the note's text, the cell may be gone from the screen, and what's written there is lost.
	if (cell && cell !== cm && cell.dom.isConnected) return writeCell(cell, text);
	const content = editor.getValue();
	const start = getFrontMatterInfo(content).contentStart;
	// Never into the note's properties: text there would break them, so it goes just below.
	const from = Math.max(cursorEnd(cm, content, editor.posToOffset(editor.getCursor('to'))), start);
	const line = content.slice(content.lastIndexOf('\n', from - 1) + 1, from);
	// A note of properties alone may end on their closing line. Then the text starts the next one.
	const fence = from === start && line ? '\n' : '';
	const above = content.slice(start, from - line.length).split('\n').at(-2) ?? '';
	const [rest = '', below = ''] = content.slice(from).split('\n', 2);
	const { added, cursor } = fit(fence ? '' : line, rest, text, { above, below });
	editor.replaceRange(fence + added, editor.offsetToPos(from));
	editor.setCursor(editor.offsetToPos(from + fence.length + cursor - (inVimNormalMode(cm) ? 1 : 0)));
}

/** In a cell the text never gets a line of its own: a line break would end the table's row. */
function writeCell(cell: EditorView, text: string): void {
	const { doc, selection } = cell.state;
	const to = cursorEnd(cell, doc.toString(), selection.main.to);
	const { added, cursor } = fit(doc.sliceString(0, to) || ' ', doc.sliceString(to), text);
	cell.dispatch({ changes: { from: to, insert: added }, selection: { anchor: to + cursor - (inVimNormalMode(cell) ? 1 : 0) } });
}

/** There the cursor is on a character, not between two. After the text it goes on the last one, or the next text would split a word. */
function inVimNormalMode(view: EditorView | undefined): boolean {
	const vim = (view as { cm?: { state: { vim?: { insertMode: boolean; visualMode: boolean } } } } | undefined)?.cm?.state.vim;
	return !!vim && !vim.insertMode && !vim.visualMode;
}

/** In Vim's normal mode, after the character the cursor is on, like Vim's "a". Not at the start of a line, where the text gets a line of its own. */
function cursorEnd(view: EditorView | undefined, content: string, at: number): number {
	if (!inVimNormalMode(view) || !at || content[at - 1] === '\n' || content[at] === '\n') return at;
	return at + (new Intl.Segmenter().segment(content.slice(at)).containing(0)?.segment.length ?? 0); // An emoji can be many characters.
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
async function show(app: App, note: TFile): Promise<boolean> {
	// A tab not opened since Obsidian started has no view yet, but its state names the file.
	if (app.workspace.getLeavesOfType('markdown').some((leaf) => leaf.getViewState().state?.file === note.path)) return false;
	const leaf = app.workspace.getLeaf('tab');
	await leaf.openFile(note);
	const { view } = leaf;
	if (view instanceof MarkdownView) view.editor.setCursor(view.editor.offsetToPos(view.editor.getValue().trimEnd().length));
	return true;
}

function freePath({ fileManager, vault }: App): string {
	const name = `${fileManager.getNewFileParent('').path}/${t('newNote')}`;
	let path = normalizePath(`${name}.md`);
	for (let i = 1; vault.getAbstractFileByPath(path); i++) path = normalizePath(`${name} ${i}.md`);
	return path;
}
