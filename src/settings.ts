import { type App, PluginSettingTab, requireApiVersion, Setting, type SettingDefinitionRender } from 'obsidian';
import type { Language } from './engine/nano.ts';
import { languages, size, t } from './i18n.ts';
import type { ModelName } from './protocol.ts';
import type OfflineDictation from './main.ts';
import { MODELS, SetupModal } from './setup.ts';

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
		plugin.registerEvent(plugin.events.on('change', () => this.refresh()));
	}

	getSettingDefinitions(): Row[] {
		const { plugin } = this;
		const { running, error, model } = plugin.download;
		const ready = plugin.installed.nano;
		let status = ready ? t('compareModels') : t('downloadOne');
		if (running) status = t('downloading', { model: MODELS[model] });
		else if (error) status = ready ? t('stoppedFull') : t('stopped');
		return [
			{
				name: t('speechModel'),
				desc: status,
				render: (setting) => {
					if (!ready) {
						const label = running ? t('showProgress') : error ? t('continue') : t('setUp');
						setting.addButton((button) => button.setButtonText(label).setCta().onClick(() => this.setUp()));
						return;
					}
					setting.addDropdown((dropdown) =>
						dropdown
							.addOption('nano', MODELS.nano)
							.addOption('full', MODELS.full)
							.setValue(plugin.model)
							.onChange((value) => {
								if (value === 'full' && !plugin.installed.full) this.setUp('full');
								else plugin.setModel(value as ModelName);
							}),
					);
				},
			},
			{
				name: t('language'),
				desc: t('languageDesc'),
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOption('auto', t('detect'))
							.addOptions(languages())
							.setValue(plugin.settings.language)
							.onChange(async (value) => {
								plugin.settings.language = value as Language;
								await plugin.saveData(plugin.settings);
							}),
					);
				},
			},
			{
				name: t('fillers'),
				desc: t('fillersDesc'),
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
				name: t('deleteModels'),
				desc: t('deleteDesc', { size: size(plugin.bytes) }),
				visible: () => plugin.bytes > 0,
				render: (setting) => {
					setting.addButton((button) =>
						button.setButtonText(t('delete')).setWarning().onClick(() => void plugin.removeModels()),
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

	private setUp(model?: ModelName): void {
		new SetupModal(this.app, this.plugin, model).open();
	}

	/** From 1.13 on, Obsidian keeps the rows, and shows the old ones when the tab opens unless it hears of a change. */
	private refresh(): void {
		if (requireApiVersion('1.13.0')) this.update();
		else if (this.containerEl.isShown()) this.display();
	}
}
