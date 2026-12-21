import { Notice, Platform, type Plugin, setTooltip } from 'obsidian';

/**
 * In the status bar: a dot and the time while recording, then "Transcribing…" until the text is there. Click it to stop.
 * Phones and tablets have no status bar, but show a dot of their own while the microphone is on. There, a notice
 * fills the wait for the text.
 */
export class Indicator {
	private readonly el: HTMLElement;
	private readonly dot: HTMLElement;
	private readonly label: HTMLElement;
	private notice: Notice | undefined;
	private text = '';

	constructor(plugin: Plugin, onClick: () => void) {
		this.el = Platform.isMobile ? createDiv() : plugin.addStatusBarItem();
		this.el.addClass('offline-dictation-indicator');
		this.el.setAttr('role', 'button');
		this.dot = this.el.createSpan({ cls: 'offline-dictation-dot' });
		this.label = this.el.createSpan();
		this.el.hide();
		plugin.registerDomEvent(this.el, 'click', onClick);
	}

	start(): void {
		this.el.addClass('mod-clickable');
		setTooltip(this.el, 'Stop recording', { placement: 'top' });
		this.dot.show();
		this.setSeconds(0);
		this.el.show();
	}

	/** Called many times a second. */
	setSeconds(seconds: number): void {
		const text = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
		if (text !== this.text) this.label.setText((this.text = text));
	}

	/** Nothing to click until the text is there. */
	transcribing(): void {
		this.el.removeClass('mod-clickable');
		setTooltip(this.el, '');
		this.dot.hide();
		this.label.setText((this.text = 'Transcribing…'));
		if (Platform.isMobile) this.notice = new Notice(this.text, 0);
	}

	hide(): void {
		this.el.hide();
		this.notice?.hide();
	}
}
