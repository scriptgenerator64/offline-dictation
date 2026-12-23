import { Notice, Platform, type Plugin, setTooltip } from 'obsidian';
import { t } from './i18n.ts';

/**
 * In the status bar: a dot and the time while recording, then "Transcribing…" until the text is there. Click it to stop.
 * Phones and tablets have no status bar, but show a dot of their own while the microphone is on. There, a notice
 * fills the wait for the text. A new recording can start during the wait, and has the indicator until it stops.
 */
export class Indicator {
	private readonly el: HTMLElement;
	private readonly dot: HTMLElement;
	private readonly label: HTMLElement;
	private notice: Notice | undefined;
	private text = '';
	private recording = false;
	/** Recordings that have stopped, and whose text is not there yet. */
	private waiting = 0;

	constructor(plugin: Plugin, onClick: () => void) {
		this.el = Platform.isMobile ? createDiv() : plugin.addStatusBarItem();
		this.el.addClass('offline-dictation-indicator');
		this.el.setAttr('role', 'button');
		this.dot = this.el.createSpan({ cls: 'offline-dictation-dot' });
		this.label = this.el.createSpan();
		this.el.hide();
		plugin.registerDomEvent(this.el, 'click', () => this.recording && onClick());
	}

	start(): void {
		this.recording = true;
		this.text = '';
		this.setSeconds(0);
		this.update();
	}

	/** Called many times a second, and for a moment after a recording stopped. */
	setSeconds(seconds: number): void {
		if (!this.recording) return;
		const text = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
		if (text !== this.text) this.label.setText((this.text = text));
	}

	/** Nothing to click until the text is there. */
	transcribing(): void {
		this.recording = false;
		this.waiting++;
		this.update();
	}

	/** The text of a recording that stopped is there, or it failed. */
	done(): void {
		this.waiting--;
		this.update();
	}

	discard(): void {
		this.recording = false;
		this.update();
	}

	private update(): void {
		const waiting = !this.recording && this.waiting > 0;
		this.el.toggleClass('mod-clickable', this.recording);
		setTooltip(this.el, this.recording ? t('stopRecording') : '', { placement: 'top' });
		this.dot.toggle(this.recording);
		if (waiting) this.label.setText((this.text = t('transcribing')));
		this.el.toggle(this.recording || waiting);
		if (waiting) {
			if (Platform.isMobile) this.notice ??= new Notice(this.text, 0);
		} else {
			this.notice?.hide();
			this.notice = undefined;
		}
	}
}
