import { Platform, type Plugin, setTooltip } from 'obsidian';
import { t } from './i18n.ts';

/** On the page while a phone shows the indicator, as a title in the title bar makes room for it. */
const SHOWN = 'offline-dictation-shown';

/**
 * In the status bar: a dot and the time while recording, then "Transcribing…" until the text is there. Click it to stop.
 * Phones and tablets have no status bar, so there it is in the middle of the title bar, and touches go through it: a
 * swipe that starts on it must still stop the recording. A new recording can start during the wait, and has the
 * indicator until it stops.
 */
export class Indicator {
	private readonly el: HTMLElement;
	private readonly dot: HTMLElement;
	private readonly label: HTMLElement;
	private text = '';
	private recording = false;
	/** Recordings that have stopped, and whose text is not there yet. */
	private waiting = 0;

	constructor(plugin: Plugin, onClick: () => void) {
		if (Platform.isMobile) {
			this.el = document.body.createDiv('mod-raised'); // Obsidian's look for what floats over a note.
			plugin.register(() => {
				this.el.remove();
				document.body.removeClass(SHOWN);
			});
		} else {
			this.el = plugin.addStatusBarItem();
			this.el.setAttr('role', 'button');
		}
		this.el.addClass('offline-dictation-indicator');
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
		if (Platform.isMobile) document.body.toggleClass(SHOWN, this.recording || waiting);
	}
}
