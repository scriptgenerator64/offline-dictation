import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepAwake } from '../src/awake.ts';

test("a phone's screen may sleep only once the last recording or download is done", () => {
	const calls: string[] = [];
	const KeepAwake = { keepAwake: async () => void calls.push('on'), allowSleep: async () => void calls.push('off') };
	(globalThis as { window?: unknown }).window = { Capacitor: { Plugins: { KeepAwake } } };
	const download = keepAwake();
	const recording = keepAwake();
	download();
	download(); // Done twice still counts once.
	assert.deepEqual(calls, ['on', 'on']);
	recording();
	assert.deepEqual(calls, ['on', 'on', 'off']);
});
