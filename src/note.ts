import { type App, type Editor, MarkdownView, type TFile } from 'obsidian';
import { append } from './segmenter.ts';

/** Where a transcript goes. Decided when the recording stops, as the user may move on while it finishes. */
export interface Target {
	file: TFile | null;
	editor: Editor | undefined;
}

export function currentTarget(app: App): Target {
	const reading = app.workspace.getActiveViewOfType(MarkdownView)?.getMode() === 'preview';
	const active = app.workspace.activeEditor;
	return { file: active?.file ?? null, editor: reading ? undefined : active?.editor };
}

/** Inserts at the cursor, or at the end if the note is no longer being edited, or in today's daily note. */
export async function insert(app: App, { file, editor }: Target, text: string): Promise<void> {
	const active = app.workspace.activeEditor;
	if (editor && active?.editor === editor && (active.file ?? null) === file) {
		const at = editor.getCursor('to');
		const before = editor.getLine(at.line).slice(0, at.ch);
		const added = append(before, text).slice(before.length);
		editor.replaceRange(added, at);
		editor.setCursor(editor.offsetToPos(editor.posToOffset(at) + added.length));
		return;
	}
	await app.vault.process(file ?? (await openDailyNote(app)), (content) => `${content.trimEnd()}\n\n${text}\n`.trimStart());
}

/** Lets Obsidian open today's note, so that its folder, name and template are the user's own. */
async function openDailyNote(app: App): Promise<TFile> {
	const { commands } = app as App & { commands: { executeCommandById(id: string): boolean } };
	return new Promise((resolve, reject) => {
		const opened = app.workspace.on('file-open', (file) => {
			app.workspace.offref(opened);
			if (file) resolve(file);
			else reject(new Error('No note is open'));
		});
		if (!commands.executeCommandById('daily-notes')) {
			app.workspace.offref(opened);
			reject(new Error('No note is open, and daily notes are turned off'));
		}
	});
}
