import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

/** Stand-ins for what exists only in Obsidian and in the build. */
const MODULES: Record<string, string> = {
	obsidian: 'export const apiVersion = "1"',
	'inline:./engine/worker.ts': 'export default ""',
	'runtime:wasm': `export default () => "${gzipSync('').toString('base64')}"`,
};
registerHooks({
	resolve: (name, context, next) =>
		name in MODULES ? { url: `data:text/javascript,${encodeURIComponent(MODULES[name]!)}`, shortCircuit: true } : next(name, context),
});
const { Engine } = await import('../src/engine.ts');

type Message = { id: number; type: string; params: { model: string; gpu: boolean } };

/** An engine with the big model, whose worker loads at once and leaves `answer` to say what comes of the sound. */
function start(answer: (model: string) => { result: unknown } | { error: string } | undefined, gpuWorks = true) {
	const loads: string[] = [];
	let workers = 0;
	(globalThis as { Worker: unknown }).Worker = class {
		onmessage?: (event: { data: unknown }) => void;
		model = '';
		constructor() {
			workers++;
		}
		postMessage({ id, type, params }: Message): void {
			if (type === 'load') loads.push(`${(this.model = params.model)} ${params.gpu ? 'gpu' : 'cpu'}`);
			const data = type === 'load' ? { result: params.gpu && !gpuWorks } : answer(this.model);
			if (data) queueMicrotask(() => this.onmessage?.({ data: { id, ...data } }));
		}
		terminate(): void {}
	};
	const stored = new Map<string, unknown>();
	const app = {
		loadLocalStorage: (key: string) => stored.get(key) ?? null,
		saveLocalStorage: (key: string, value: unknown) => void (value === null ? stored.delete(key) : stored.set(key, value)),
	};
	const engine = new Engine(app as never);
	engine.use('full');
	let fellBack = 0;
	engine.onFallBack = () => fellBack++;
	const text = engine.transcribe(new Float32Array(1), { language: 'en', style: 'clean' });
	text.catch(() => {});
	const loaded = async (count: number) => {
		while (loads.length < count) await new Promise((resolve) => setTimeout(resolve, 1));
		await new Promise((resolve) => setTimeout(resolve, 1));
	};
	return { engine, text, loads, loaded, stored, fellBack: () => fellBack, workers: () => workers };
}

test('a model that takes over starts afresh with the sound on its way, on the GPU', async () => {
	const { engine, text, loads, loaded, fellBack } = start((model) => (model === 'nano' ? { result: 'text' } : undefined));
	await loaded(1);
	engine.use('nano');
	assert.equal(await text, 'text');
	assert.deepEqual(loads, ['full gpu', 'nano gpu']);
	assert.equal(fellBack(), 0);
});

test('closing the engine or turning the plugin off is no failure of the big model', async () => {
	for (const stop of ['close', 'turnOff'] as const) {
		const { engine, text, loads, loaded, stored, fellBack } = start((model) => (model === 'nano' ? { result: 'text' } : undefined));
		await loaded(1);
		engine[stop]();
		await assert.rejects(text);
		assert.deepEqual(loads, ['full gpu']);
		assert.equal(fellBack(), 0);
		assert.equal(stored.size, 0);
	}
});

test('Nano takes over on the CPU when the big model fails', async () => {
	const { text, loads, fellBack } = start((model) => (model === 'nano' ? { result: 'text' } : { error: 'failed' }));
	assert.equal(await text, 'text');
	assert.deepEqual(loads, ['full gpu', 'nano cpu']);
	assert.equal(fellBack(), 1);
});

test('the big model goes on with the CPU in a new worker when the GPU fails', async () => {
	const { engine, text, loads, fellBack, workers } = start(() => ({ result: 'text' }), false);
	assert.equal(await text, 'text');
	assert.deepEqual(loads, ['full gpu', 'full cpu']);
	assert.equal(workers(), 2);
	assert.equal(fellBack(), 0);
	engine.close();
	await engine.transcribe(new Float32Array(1), { language: 'en', style: 'clean' });
	assert.deepEqual(loads, ['full gpu', 'full cpu', 'full cpu']);
});
