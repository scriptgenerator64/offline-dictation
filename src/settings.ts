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
		const { installed, tried } = plugin.device;
		containerEl.empty();

		new Setting(containerEl)
			.setName('First-time setup')
			.setDesc('Download the speech model, try it, and set your shortcut.')
			.addButton((button) => {
				button.setButtonText('Open').onClick(() => new SetupModal(this.app, plugin, () => this.display()).open());
				if (!installed || !tried) button.setCta();
			});

		new Setting(containerEl)
			.setName('Language')
			.setDesc('Pick yours if short recordings come out in the wrong language.')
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
				.setDesc('Cohere Transcribe 2 Nano, 333 MB on this device.')
				.addButton((button) =>
					button.setButtonText('Remove').onClick(async () => {
						await plugin.removeModel();
						this.display();
					}),
				);
		}
	}
}
