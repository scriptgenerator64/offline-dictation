import { type App, PluginSettingTab, Setting } from 'obsidian';
import { type Language, LANGUAGES } from './engine/nano.ts';
import type OfflineDictation from './main.ts';
import { SetupModal } from './setup.ts';

export interface Settings {
	language: Language;
	clean: boolean;
}

export const DEFAULT_SETTINGS: Settings = { language: 'auto', clean: true };

export class OfflineDictationSettingTab extends PluginSettingTab {
	private readonly plugin: OfflineDictation;

	constructor(app: App, plugin: OfflineDictation) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl, plugin } = this;
		const { installed, lastRun } = plugin.device;
		containerEl.empty();

		new Setting(containerEl)
			.setName('First-time setup')
			.setDesc(
				installed && lastRun
					? 'Done on this device. Open it to test again or to change the shortcut.'
					: 'Three steps: download the speech model, try it, and set the shortcut.',
			)
			.addButton((button) => {
				button.setButtonText('Open').onClick(() => new SetupModal(this.app, plugin, () => this.display()).open());
				if (!installed || !lastRun) button.setCta();
			});

		new Setting(containerEl)
			.setName('Language')
			.setDesc('Choosing one is more accurate for recordings of a few seconds.')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('auto', 'Detect automatically')
					.addOptions(LANGUAGES)
					.setValue(plugin.settings.language)
					.onChange(async (value) => {
						plugin.settings.language = value as Language;
						await plugin.saveData(plugin.settings);
					}),
			);

		new Setting(containerEl)
			.setName('Clean up speech')
			.setDesc('Leaves out filler words, repetitions and false starts.')
			.addToggle((toggle) =>
				toggle.setValue(plugin.settings.clean).onChange(async (value) => {
					plugin.settings.clean = value;
					await plugin.saveData(plugin.settings);
				}),
			);

		if (installed) {
			new Setting(containerEl)
				.setName('Speech model')
				.setDesc('Cohere Transcribe 2 Nano, 333 MB. Stored on this device, outside the vault.')
				.addButton((button) =>
					button.setButtonText('Remove').onClick(async () => {
						await plugin.removeModel();
						this.display();
					}),
				);
		}
	}
}
