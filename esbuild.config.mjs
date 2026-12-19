import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build, context } from 'esbuild';

const production = process.argv[2] === 'production';
const shared = { bundle: true, minify: production, target: 'es2022', logLevel: 'info' };

/** `import source from 'inline:./file.ts'` bundles the file and returns its code as a string. */
const inline = {
	name: 'inline',
	setup({ onResolve, onLoad }) {
		onResolve({ filter: /^inline:/ }, ({ path, resolveDir }) => ({
			path: new URL(path.slice('inline:'.length), `file://${resolveDir}/`).pathname,
			namespace: 'inline',
		}));
		onLoad({ filter: /.*/, namespace: 'inline' }, async ({ path }) => {
			const result = await build({
				...shared,
				entryPoints: [path],
				format: 'esm',
				write: false,
				metafile: true,
				logLevel: 'silent',
				loader: { '.gz': 'binary' },
			});
			return {
				contents: result.outputFiles[0].text,
				loader: 'text',
				watchFiles: Object.keys(result.metafile.inputs),
			};
		});
	},
};

/**
 * `import runtime from 'runtime:wasm'` is ONNX Runtime's WebAssembly file, gzipped, as base64.
 * It is a function, so that the nine megabytes only become a string when the model is loaded.
 */
const runtime = {
	name: 'runtime',
	setup({ onResolve, onLoad }) {
		onResolve({ filter: /^runtime:/ }, ({ path }) => ({ path, namespace: 'runtime' }));
		onLoad({ filter: /.*/, namespace: 'runtime' }, async () => {
			const wasm = new URL('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', import.meta.url);
			const base64 = gzipSync(await readFile(wasm), { level: 9 }).toString('base64');
			return { contents: `export default () => "${base64}";`, loader: 'js' };
		});
	},
};

const options = {
	...shared,
	entryPoints: ['src/main.ts'],
	outfile: 'main.js',
	format: 'cjs',
	external: ['obsidian'],
	plugins: [inline, runtime],
};

if (production) await build(options);
else await (await context(options)).watch();
