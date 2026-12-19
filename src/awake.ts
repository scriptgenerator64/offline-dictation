/**
 * Keeps the screen on, as a phone that locks stops both recordings and downloads.
 * The system drops the request whenever the app leaves the screen, so it is made again on return.
 */
export function keepAwake(): () => void {
	let lock: WakeLockSentinel | undefined;
	const request = () => void navigator.wakeLock?.request('screen').then((granted) => (lock = granted)).catch(() => {});
	request();
	document.addEventListener('visibilitychange', request);
	return () => {
		document.removeEventListener('visibilitychange', request);
		void lock?.release();
	};
}
