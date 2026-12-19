/**
 * Finds when each label was said: the likeliest way to spread them, in order, over the frames of the recording.
 * `scores` has the log-probability of every class for every frame. The last class, the blank, says that nothing new
 * was said. Returns the middle frame of each label, or nothing if there are too few frames.
 */
export function align(scores: Float32Array, classes: number, labels: number[]): number[] {
	const frames = scores.length / classes;
	// The path goes through these states in order. It may stay in one, and it may skip a blank between two labels.
	const path = [classes - 1, ...labels.flatMap((label) => [label, classes - 1])];
	const cameFrom = new Uint8Array(frames * path.length);
	let best = new Float32Array(path.length).fill(-Infinity);
	for (let t = 0; t < frames; t++) {
		const next = new Float32Array(path.length);
		path.forEach((label, s) => {
			const mayJump = s % 2 === 1 && s > 1 && label !== path[s - 2];
			const before = t === 0 ? [s < 2 ? 0 : -Infinity] : [best[s]!, s > 0 ? best[s - 1]! : -Infinity, mayJump ? best[s - 2]! : -Infinity];
			const step = before.indexOf(Math.max(...before));
			cameFrom[t * path.length + s] = step;
			next[s] = before[step]! + scores[t * classes + label]!;
		});
		best = next;
	}
	let state = best.at(-1)! > best.at(-2)! ? path.length - 1 : path.length - 2;
	if (!labels.length || best[state] === -Infinity) return [];
	const spans = labels.map(() => ({ first: 0, last: -1 }));
	for (let t = frames - 1; t >= 0; t--) {
		if (state % 2 === 1) {
			const span = spans[(state - 1) / 2]!;
			span.first = t;
			if (span.last < 0) span.last = t;
		}
		state -= cameFrom[t * path.length + state]!;
	}
	return spans.map(({ first, last }) => (first + last) / 2);
}
