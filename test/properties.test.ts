import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transcript } from '../src/engine/nano.ts';
import { fit, join } from '../src/segmenter.ts';

/** The same random numbers on every run, so a failure can be run again. */
function random(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Words said over a recording, each lasting 0.25 s, cut into pieces the way Segmenter cuts them: once 10 s are in (12 s
 * after the first piece, with the 2 s heard again), at the quietest 0.1 s of the last 5 s. A piece hears the words
 * whose middle falls inside it, and times them with an error of up to `jitter` seconds.
 */
function dictate(next: () => number, jitter: number): { said: string; pieces: Transcript[] } {
	const words: { word: string; seconds: number }[] = [];
	for (let seconds = 0.3 + next(); seconds < 15 + next() * 60; seconds += 0.3 + next() * (next() < 0.1 ? 4 : 0.6))
		words.push({ word: `w${words.length}`, seconds });
	const total = (words.at(-1)?.seconds ?? 0) + 0.5;
	const sound = (from: number, to: number) =>
		words.reduce((sum, { seconds }) => sum + Math.max(0, Math.min(to, seconds + 0.125) - Math.max(from, seconds - 0.125)), 0);
	const pieces: Transcript[] = [];
	for (let start = 0; ; ) {
		const full = start + (start ? 12 : 10);
		let end = total;
		let lowest = Infinity;
		if (full < total)
			for (let step = 0; step < 50; step++) {
				const at = full - 5 + step / 10;
				if (sound(at, at + 0.1) < lowest) [end, lowest] = [at + 0.05, sound(at, at + 0.1)];
			}
		const heard = words.filter(({ seconds }) => seconds >= start && seconds < end);
		let text = '';
		const timed = heard.map(({ word, seconds }) => {
			text += text ? ' ' : '';
			const at = text.length;
			text += word;
			return { at, end: text.length, seconds: Math.max(0, seconds - start + (next() * 2 - 1) * jitter) };
		});
		pieces.push({ text, words: timed, seconds: end - start });
		if (end >= total) break;
		start = end - 2;
	}
	return { said: words.map(({ word }) => word).join(' '), pieces };
}

test('joining pieces loses no word and doubles none: 2,000 random recordings', () => {
	const next = random(1);
	for (let run = 0; run < 2000; run++) {
		const { said, pieces } = dictate(next, 0);
		assert.equal(join(pieces), said, `run ${run}`);
	}
});

test('the same with word timings off by up to 80 ms, as the model gives them', () => {
	const next = random(2);
	for (let run = 0; run < 2000; run++) {
		const { said, pieces } = dictate(next, 0.08);
		assert.equal(join(pieces), said, `run ${run}`);
	}
});

const pick = <T>(next: () => number, items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
const CHARS = ['a', 'Z', 'é', ' ', ' ', ',', '.', '?', '(', '“', '1', '-', '|', '#', '\t', '你', '。', '😀', '*'];
const TEXTS = ['Hello there.', 'I think so.', 'NASA called.', 'Why not?', 'And then...', 'U.S. and Canada.', '你好。', 'Oké, fine!'];

test('what fit() adds is the text, a space or line break around it, and nothing else: 20,000 random cursors', () => {
	const next = random(3);
	for (let run = 0; run < 20000; run++) {
		const line = Array.from({ length: Math.floor(next() * 6) }, () => pick(next, CHARS)).join('');
		const rest = Array.from({ length: Math.floor(next() * 6) }, () => pick(next, CHARS)).join('');
		const text = pick(next, TEXTS);
		const { added, cursor } = fit(line, rest, text);
		const where = JSON.stringify({ line, rest, text, added, cursor });
		// The text itself, up to a first capital made small and a last full stop taken off.
		const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
		const said = [text, lower(text), text.slice(0, -1), lower(text.slice(0, -1))].find((s) =>
			[...['', ' '].flatMap((p) => ['', ' ', '\n', '\n\n'].map((s2) => p + s + s2))].includes(added),
		);
		assert.ok(said !== undefined, where);
		const before = added.startsWith(' ') ? ' ' : '';
		const after = added.slice(before.length + said.length);
		assert.equal(cursor, before.length + said.length + (after === ' ' ? 1 : 0), where);
		// Only an unfinished sentence changes the text: a small first letter, but never in "I", and no full stop if the
		// line goes on.
		const unfinished = /[\p{L},，、،](\]\]|[*_=~`"”’)])*\s*$/u.test(line);
		if (said.charAt(0) !== text.charAt(0)) assert.ok(unfinished && !/^I\b/.test(text), where);
		if (said.length < text.length) assert.ok(unfinished && rest.trim() !== '', where);
		// No double space, and a line break only at the start of a line.
		if (/\s$/.test(line) || !line) assert.equal(before, '', where);
		if (line) assert.ok(!after.includes('\n'), where);
		if (/^\s/.test(rest) || !rest) assert.ok(!after.startsWith(' '), where);
	}
});
