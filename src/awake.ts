/** Obsidian's own switch for a phone's screen, which its Sync uses. Unlike the web's wake lock, it needs no tap. */
interface KeepAwake {
	keepAwake(): Promise<void>;
	allowSleep(): Promise<void>;
}

/** The recordings and downloads that need the screen on. The phone's switch doesn't count them. */
const holders = new Set<object>();

/**
 * Keeps the screen on, as a phone that locks stops both recordings and downloads.
 * The web's wake lock is dropped whenever the app leaves the screen, so it is requested again on return.
 */
export function keepAwake(): () => void {
	const native = (window as { Capacitor?: { Plugins?: { KeepAwake?: KeepAwake } } }).Capacitor?.Plugins?.KeepAwake;
	if (native) {
		const holder = {};
		holders.add(holder);
		void native.keepAwake().catch(() => {});
		return () => {
			holders.delete(holder);
			if (!holders.size) void native.allowSleep().catch(() => {});
		};
	}
	let lock: WakeLockSentinel | undefined;
	let released = false;
	const request = () =>
		void navigator.wakeLock
			?.request('screen')
			.then((granted) => (released ? void granted.release() : (lock = granted)))
			.catch(() => {});
	request();
	document.addEventListener('visibilitychange', request);
	return () => {
		released = true;
		document.removeEventListener('visibilitychange', request);
		void lock?.release();
	};
}
