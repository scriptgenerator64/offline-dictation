import { Platform, type Plugin, setIcon } from 'obsidian';

/** Shows that a recording is running: in the status bar, or floating on phones, which have none. Click it to stop. */
export class Indicator {
	private readonly el: HTMLElement;
	private readonly label: HTMLElement;
	private text = '';

	constructor(plugin: Plugin, onClick: () => void) {
		this.el = Platform.isMobile ? document.body.createDiv({ cls: 'offline-dictation-floating' }) : plugin.addStatusBarItem();
		this.el.addClass('offline-dictation-indicator', 'mod-clickable');
		this.el.setAttrs({ role: 'button', 'aria-label': 'Stop recording', 'data-tooltip-position': 'top' });
		setIcon(this.el.createSpan({ cls: 'offline-dictation-icon' }), 'mic');
		this.label = this.el.createSpan();
		this.el.hide();
		plugin.register(() => this.el.remove());
		plugin.registerDomEvent(this.el, 'click', onClick);
	}

	start(): void {
		this.el.removeClass('is-transcribing');
		this.setText('0:00');
		this.el.show();
	}

	/** Called many times a second. */
	setSeconds(seconds: number): void {
		this.setText(`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`);
	}

	transcribing(): void {
		this.el.addClass('is-transcribing');
		this.setText('Transcribing…');
	}

	hide(): void {
		this.el.hide();
	}

	private setText(text: string): void {
		if (text !== this.text) this.label.setText((this.text = text));
	}
}
