import { type App, type Editor, getFrontMatterInfo, MarkdownView, normalizePath, type TFile } from 'obsidian';
import { gap } from './segmenter.ts';

/** Where a transcript goes. Decided when the recording stops, as the user may move on while it finishes. */
export interface Target {
	file: TFile | null;
	editor: Editor | undefined;
	/** The note's text and the cursor's place in it, to see if the user has typed or clicked since. */
	content?: string;
	at?: number;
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
	const editor = reading ? undefined : active?.editor;
	return { file: active?.file ?? null, editor, content: editor?.getValue(), at: editor?.posToOffset(editor.getCursor('to')) };
}

/** Inserts at the cursor, or at the end if the user has typed or clicked since, or the note is no longer being edited. */
export async function insert(app: App, { file, editor, content, at }: Target, text: string): Promise<void> {
	const now = currentTarget(app);
	if (editor && now.editor === editor && now.file === file) return write(editor, text, now.content === content && now.at === at ? at : undefined);
	// Only a note takes text at its end: a Canvas card's editor, for one, belongs to a .canvas file of JSON.
	const note = file?.extension === 'md' ? file : await openOtherNote(app);
	await app.vault.process(note, (content) => (content.trim() ? `${content.trimEnd()}\n\n${text}\n` : `${text}\n`));
}

/** Inserts at `at`, or at the end without moving the cursor. */
function write(editor: Editor, text: string, at: number | undefined): void {
	const content = editor.getValue();
	let from = at ?? 0;
	let to = from;
	let added = text;
	if (from <= getFrontMatterInfo(content).contentStart) {
		// Obsidian opens a note with the cursor before the first word. Nobody put it there, so the text goes to the end.
		from = content.trimEnd().length;
		to = content.length;
		if (from > 0) added = `\n\n${text}`;
	} else {
		const line = content.slice(content.lastIndexOf('\n', from - 1) + 1, from);
		const next = content.slice(from, from + 1);
		added = gap(line, text) + text + (/[\p{L}\p{N}]/u.test(next) ? gap(text, next) : '');
	}
	editor.replaceRange(added, editor.offsetToPos(from), editor.offsetToPos(to));
	if (at !== undefined) editor.setCursor(editor.offsetToPos(from + added.length));
}

/** With no note open, the text goes into today's daily note, or into a new note if daily notes are turned off. */
async function openOtherNote(app: App): Promise<TFile> {
	const daily = await (app as Internals).internalPlugins.getEnabledPluginById('daily-notes')?.getDailyNote();
	const file = daily ?? (await app.vault.create(freePath(app), ''));
	await app.workspace.getLeaf('tab').openFile(file); // Not over what the user has open, such as a PDF.
	return file;
}

function freePath({ fileManager, vault }: App): string {
	const name = `${fileManager.getNewFileParent('').path}/Dictation`;
	let path = normalizePath(`${name}.md`);
	for (let i = 1; vault.getAbstractFileByPath(path); i++) path = normalizePath(`${name} ${i}.md`);
	return path;
}
