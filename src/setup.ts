import { type App, type EventRef, type Hotkey, Modal, Platform, ProgressBarComponent, Setting, setIcon } from 'obsidian';
import type OfflineDictation from './main.ts';
import { DOWNLOAD_BYTES, TOO_OLD } from './engine/files.ts';

const COMMAND = 'offline-dictation:toggle-recording';
const percent = (done: number) => `${Math.floor(done * 100)}%`;

/** Parts of Obsidian that have no public API. */
type Internals = App & {
	vault: { getConfig(key: string): unknown; setConfig(key: string, value: unknown): void };
	hotkeyManager: {
		getHotkeys(id: string): Hotkey[] | undefined;
		setHotkeys(id: string, hotkeys: Hotkey[]): void;
		printHotkeyForCommand(id: string): string;
		save(): Promise<void>;
	};
	setting: { open(): void; openTabById(id: string): { setQuery(query: string): void } };
};

/** The two steps from a new device to working dictation. Each shows whether it is done. */
export class SetupModal extends Modal {
	private readonly plugin: OfflineDictation;
	private readonly onDone: () => void;
	private refs: EventRef[] = [];
	private progress: { bar: ProgressBarComponent; text: HTMLElement; from: { time: number; done: number } | undefined } | undefined;

	constructor(app: App, plugin: OfflineDictation, onDone: () => void = () => {}) {
		super(app);
		this.plugin = plugin;
		this.onDone = onDone;
	}

	onOpen(): void {
		this.setTitle('Set up Offline Dictation');
		const { events } = this.plugin;
		this.refs = [events.on('change', () => this.render()), events.on('progress', () => this.showProgress(true))];
		this.render();
	}

	onClose(): void {
		for (const ref of this.refs) this.plugin.events.offref(ref);
		this.onDone();
	}

	private render(): void {
		this.contentEl.empty();
		this.progress = undefined;
		this.downloadStep();
		if (Platform.isMobile) this.swipeStep();
		else this.hotkeyStep();
	}

	private step(name: string, done: boolean): Setting {
		const setting = new Setting(this.contentEl).setName(name);
		if (done) setIcon(setting.nameEl.createSpan({ cls: 'offline-dictation-done', attr: { 'aria-label': 'Done' } }), 'check');
		return setting;
	}

	private downloadStep(): void {
		const { plugin } = this;
		const { running, done, error } = plugin.download;
		const step = this.step('Download the speech model', plugin.installed);
		if (plugin.installed) return;
		if (running) {
			step.setDesc('Keep Obsidian open.');
			const text = step.descEl.createDiv({ cls: 'offline-dictation-progress' });
			this.progress = { bar: new ProgressBarComponent(step.descEl), text, from: undefined };
			this.showProgress();
		} else if (error === TOO_OLD) {
			step.setDesc(error); // Nothing to continue: the download can never work here.
		} else {
			const size = Math.round(DOWNLOAD_BYTES / 1e6);
			step.setDesc(
				error
					? `Stopped at ${percent(done)}. Check your connection and free space, then continue. (${error})`
					: `A one-time download of ${size} MB. After that, everything works offline.`,
			);
			step.addButton((button) =>
				button
					.setButtonText(error ? 'Continue' : 'Download')
					.setCta()
					.onClick(() => void plugin.install()),
			);
		}
	}

	/** The speed counts from the first news of this download, as what was there before may be from an earlier one. */
	private showProgress(news = false): void {
		if (!this.progress) return;
		const { done } = this.plugin.download;
		const now = performance.now();
		const from = news ? (this.progress.from ??= { time: now, done }) : this.progress.from;
		const seconds = from ? (now - from.time) / 1000 : 0;
		const minutesLeft = from ? Math.ceil((1 - done) / ((done - from.done) / seconds) / 60) : NaN;
		const left = seconds < 5 || !(minutesLeft > 0 && Number.isFinite(minutesLeft)) ? '' : `, about ${minutesLeft} min left`;
		this.progress.text.setText(percent(done) + left);
		this.progress.bar.setValue(done * 100);
	}

	private swipeStep(): void {
		const { vault } = this.app as Internals;
		const done = vault.getConfig('mobilePullAction') === COMMAND;
		const step = this.step('Swipe down to dictate', done);
		step.setDesc(`Swipe down on a note to start and stop recording. If you’ve scrolled down, swipe from the empty space in the title bar.${done ? '' : ' Replaces your current pull-down action.'}`);
		if (done) return;
		step.addButton((button) => {
			button.setButtonText('Turn on').onClick(() => {
				vault.setConfig('mobilePullAction', COMMAND);
				this.render();
			});
			if (this.plugin.installed) button.setCta();
		});
	}

	private hotkeyStep(): void {
		const { hotkeyManager, setting } = this.app as Internals;
		const done = (hotkeyManager.getHotkeys(COMMAND) ?? []).length > 0;
		const key = done ? hotkeyManager.printHotkeyForCommand(COMMAND) : Platform.isMacOS ? 'Option + Q' : 'Alt + Q';
		const step = this.step(`${key} to dictate`, done);
		step.setDesc(`Press ${key} to start and stop recording.`);
		step.addButton((button) => {
			if (done) {
				button.setButtonText('Change').onClick(() => {
					this.close();
					setting.open();
					setting.openTabById('hotkeys').setQuery('Offline Dictation');
				});
				return;
			}
			button.setButtonText('Turn on').onClick(() => {
				hotkeyManager.setHotkeys(COMMAND, [{ modifiers: ['Alt'], key: 'Q' }]);
				void hotkeyManager.save();
				this.render();
			});
			if (this.plugin.installed) button.setCta();
		});
	}
}
