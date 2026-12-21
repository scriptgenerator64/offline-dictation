import { type App, PluginSettingTab, requireApiVersion, Setting, type SettingDefinitionRender } from 'obsidian';
import { MODEL_BYTES } from './engine/files.ts';
import type { Language } from './engine/nano.ts';
import { LANGUAGES } from './protocol.ts';
import type OfflineDictation from './main.ts';
import { SetupModal } from './setup.ts';

export interface Settings {
	language: Language;
	clean: boolean;
}

export const DEFAULT_SETTINGS: Settings = { language: 'auto', clean: true };

interface Row extends SettingDefinitionRender {
	desc: string;
	visible?: () => boolean;
	/** Returns nothing, because Obsidian would call it as a clean-up. */
	render: (setting: Setting) => undefined;
}

export class OfflineDictationSettingTab extends PluginSettingTab {
	private readonly plugin: OfflineDictation;

	constructor(app: App, plugin: OfflineDictation) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): Row[] {
		const { plugin } = this;
		return [
			{
				name: 'First-time setup',
				desc: 'Download the speech model and set your shortcut.',
				render: (setting) => {
					setting.addButton((button) => {
						button.setButtonText('Open').onClick(() => new SetupModal(this.app, plugin, () => this.refresh()).open());
						if (!plugin.installed) button.setCta();
					});
				},
			},
			{
				name: 'Language',
				desc: 'Choose yours if the wrong one gets detected.',
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOption('auto', 'Detect automatically')
							.addOptions(LANGUAGES)
							.setValue(plugin.settings.language)
							.onChange(async (value) => {
								plugin.settings.language = value as Language;
								await plugin.saveData(plugin.settings);
							}),
					);
				},
			},
			{
				name: 'Remove filler words',
				desc: 'Leaves out “um”, repeated words and false starts.',
				render: (setting) => {
					setting.addToggle((toggle) =>
						toggle.setValue(plugin.settings.clean).onChange(async (value) => {
							plugin.settings.clean = value;
							await plugin.saveData(plugin.settings);
						}),
					);
				},
			},
			{
				name: 'Speech model',
				desc: `Cohere Transcribe 2 Nano. It takes ${Math.round(MODEL_BYTES / 1e6)} MB on this device. Remove it before you uninstall the plugin.`,
				visible: () => plugin.installed,
				render: (setting) => {
					setting.addButton((button) =>
						button.setButtonText('Remove').setWarning().onClick(async () => {
							await plugin.removeModel();
							this.refresh();
						}),
					);
				},
			},
		];
	}

	/** Obsidian draws the rows itself from 1.13 on. This does it for older versions. */
	display(): void {
		this.containerEl.empty();
		for (const { name, desc, visible, render } of this.getSettingDefinitions()) {
			if (visible?.() === false) continue;
			render(new Setting(this.containerEl).setName(name).setDesc(desc));
		}
	}

	private refresh(): void {
		if (requireApiVersion('1.13.0')) this.update();
		else this.display();
	}
}
