import { type App, type EventRef, Modal, Platform, ProgressBarComponent, Setting, setIcon } from 'obsidian';
import type OfflineDictation from './main.ts';
import { DOWNLOAD_BYTES } from './protocol.ts';

const COMMAND = 'offline-dictation:toggle-recording';
const megabytes = (bytes: number) => Math.round(bytes / 1e6);

/** Parts of Obsidian that have no public API. */
type Internals = App & {
	vault: { getConfig(key: string): unknown; setConfig(key: string, value: unknown): void };
	hotkeyManager: { getHotkeys(id: string): unknown[] | undefined };
	setting: { open(): void; openTabById(id: string): { setQuery(query: string): void } };
};

/** The three steps from a new device to working dictation. Each shows whether it is done. */
export class SetupModal extends Modal {
	private readonly plugin: OfflineDictation;
	private readonly onDone: () => void;
	private refs: EventRef[] = [];
	private heard = '';
	private progress: { bar: ProgressBarComponent; text: HTMLElement; from: { time: number; bytes: number } | undefined } | undefined;

	constructor(app: App, plugin: OfflineDictation, onDone: () => void = () => {}) {
		super(app);
		this.plugin = plugin;
		this.onDone = onDone;
	}

	onOpen(): void {
		this.setTitle('Set up Offline Dictation');
		const { events } = this.plugin;
		this.refs = [events.on('change', () => this.render()), events.on('progress', () => this.showProgress())];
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
		this.tryStep();
		if (Platform.isMobile) this.swipeStep();
		else this.hotkeyStep();
	}

	/** The first two steps are done, which makes the shortcut the next thing to do. */
	private get tried(): boolean {
		return this.plugin.device.installed && this.plugin.device.lastRun !== undefined;
	}

	private step(name: string, done: boolean): Setting {
		const setting = new Setting(this.contentEl).setName(name);
		if (done) setIcon(setting.controlEl.createSpan({ cls: 'offline-dictation-done', attr: { 'aria-label': 'Done' } }), 'check');
		return setting;
	}

	private downloadStep(): void {
		const { plugin } = this;
		const { running, bytes, error } = plugin.download;
		const step = this.step('1. Download the speech model', plugin.device.installed);
		if (plugin.device.installed) {
			step.setDesc('Dictation now works offline on this device.');
		} else if (running) {
			step.setDesc('Keep Obsidian open. If the connection drops, the download carries on from where it stopped.');
			const text = step.descEl.createDiv({ cls: 'offline-dictation-progress' });
			this.progress = { bar: new ProgressBarComponent(step.descEl), text, from: undefined };
			this.showProgress();
		} else {
			const size = megabytes(DOWNLOAD_BYTES);
			step.setDesc(
				error
					? `Stopped at ${megabytes(bytes)} of ${size} MB: ${error}. It carries on from where it stopped.`
					: `${size} MB, once on each device. After that your voice is transcribed here and never leaves the device.`,
			);
			step.addButton((button) =>
				button
					.setButtonText(error ? 'Continue' : 'Download')
					.setCta()
					.onClick(() => void plugin.install()),
			);
		}
	}

	private showProgress(): void {
		if (!this.progress) return;
		const { bytes } = this.plugin.download;
		const now = performance.now();
		const from = (this.progress.from ??= { time: now, bytes });
		const seconds = (now - from.time) / 1000;
		const minutesLeft = (DOWNLOAD_BYTES - bytes) / ((bytes - from.bytes) / seconds) / 60;
		const left = seconds < 5 || !Number.isFinite(minutesLeft) ? '' : minutesLeft < 1 ? ' · less than a minute left' : ` · about ${Math.round(minutesLeft)} min left`;
		this.progress.text.setText(`${megabytes(bytes)} of ${megabytes(DOWNLOAD_BYTES)} MB${left}`);
		this.progress.bar.setValue((bytes / DOWNLOAD_BYTES) * 100);
	}

	private tryStep(): void {
		const { plugin } = this;
		const { state } = plugin;
		const { installed, lastRun } = plugin.device;
		const step = this.step('2. Try it', lastRun !== undefined);
		if (state === 'recording') {
			step.setDesc('Recording. Say a sentence, then stop.');
		} else if (this.heard) {
			step.setDesc(
				createFragment((fragment) => {
					fragment.createDiv({ cls: 'offline-dictation-heard', text: `“${this.heard}”` });
					fragment.createDiv({ text: lastRun });
				}),
			);
		} else {
			step.setDesc('Record a sentence to check the microphone and see how fast this device is. Nothing is written to your notes.');
		}
		step.addButton((button) => {
			button
				.setButtonText(state === 'recording' ? 'Stop' : state === 'working' ? 'One moment…' : this.heard ? 'Record again' : 'Record')
				.setDisabled(!installed || state === 'working')
				.onClick(() => void plugin.toggle((text) => (this.heard = text)));
			if (state === 'recording') button.setWarning();
			else if (installed && !lastRun) button.setCta();
		});
	}

	private swipeStep(): void {
		const { vault } = this.app as Internals;
		const done = vault.getConfig('mobilePullAction') === COMMAND;
		const step = this.step('3. Swipe down to record', done);
		if (done) {
			step.setDesc('Pull down on a note to start recording, and again to stop. To change it, go to Settings → Mobile.');
		} else {
			step.setDesc('Makes pulling down on a note start and stop a recording. It replaces the current pull-down action.');
			step.addButton((button) => {
				button.setButtonText('Turn on').onClick(() => {
					vault.setConfig('mobilePullAction', COMMAND);
					this.render();
				});
				if (this.tried) button.setCta();
			});
		}
	}

	private hotkeyStep(): void {
		const { hotkeyManager, setting } = this.app as Internals;
		const done = (hotkeyManager.getHotkeys(COMMAND) ?? []).length > 0;
		const step = this.step('3. Set a hotkey', done);
		step.setDesc('Choose a key for “Toggle recording”. The microphone icon in the ribbon does the same.');
		step.addButton((button) => {
			button.setButtonText(done ? 'Change' : 'Set hotkey').onClick(() => {
				this.close();
				setting.open();
				setting.openTabById('hotkeys').setQuery('Offline Dictation');
			});
			if (!done && this.tried) button.setCta();
		});
	}
}
