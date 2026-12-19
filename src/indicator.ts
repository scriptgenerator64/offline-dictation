import { Notice, Platform, type Plugin } from 'obsidian';

/**
 * A dot and the time: solid while recording, hollow while the last words are transcribed. Click it to stop.
 * It sits in the status bar, or in one of Obsidian's own notices on phones and tablets, which have no status bar.
 */
export class Indicator {
	private readonly el: HTMLElement;
	private readonly dot: HTMLElement;
	private readonly time: HTMLElement;
	private readonly onClick: () => void;
	private notice: Notice | undefined;
	private text = '';

	constructor(plugin: Plugin, onClick: () => void) {
		this.onClick = onClick;
		this.el = Platform.isMobile ? createDiv() : plugin.addStatusBarItem();
		this.el.addClass('offline-dictation-indicator', 'mod-clickable');
		this.el.setAttrs({ role: 'button', 'aria-label': 'Stop recording', 'data-tooltip-position': 'top' });
		this.dot = this.el.createSpan({ cls: 'offline-dictation-dot' });
		this.time = this.el.createSpan();
		this.el.hide();
		plugin.registerDomEvent(this.el, 'click', onClick);
	}

	start(): void {
		this.dot.removeClass('is-hollow');
		this.setSeconds(0);
		this.el.show();
		if (!Platform.isMobile) return;
		const content = createFragment();
		content.append(this.el);
		this.notice = new Notice(content, 0);
		// Goes before Obsidian's own handler, which would hide the notice while the last words are still on their way.
		const stop = (event: MouseEvent) => {
			event.stopImmediatePropagation();
			this.onClick();
		};
		this.notice.containerEl.addEventListener('click', stop, { capture: true });
	}

	/** Called many times a second. */
	setSeconds(seconds: number): void {
		const text = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
		if (text !== this.text) this.time.setText((this.text = text));
	}

	transcribing(): void {
		this.dot.addClass('is-hollow');
	}

	hide(): void {
		if (this.notice) this.notice.hide();
		else this.el.hide();
	}
}
