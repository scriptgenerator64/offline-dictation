declare module 'inline:*' {
	const source: string;
	export default source;
}
declare module 'runtime:*' {
	const base64: () => string;
	export default base64;
}
declare module '*.gz' {
	const bytes: Uint8Array<ArrayBuffer>;
	export default bytes;
}

// Worker-only file access, which TypeScript leaves out of its DOM library.
interface FileSystemSyncAccessHandle {
	read(buffer: ArrayBufferView, options?: { at?: number }): number;
	write(buffer: ArrayBufferView, options?: { at?: number }): number;
	getSize(): number;
	truncate(size: number): void;
	flush(): void;
	close(): void;
}
interface FileSystemFileHandle {
	createSyncAccessHandle(options?: { mode?: 'read-only' }): Promise<FileSystemSyncAccessHandle>;
}

// Also missing there.
interface AudioContextOptions {
	sinkId?: { type: 'none' };
}
