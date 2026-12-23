import { getLanguage } from 'obsidian';
import { LANGUAGES } from './protocol.ts';
import { TEXTS, type TextName } from './texts.ts';

/** The language that Obsidian is set to, or English if there are no texts in it. */
function locale(): string {
	const code = getLanguage();
	return [code, code.split('-')[0]!].find((it) => it in TEXTS) ?? 'en';
}

export function t(name: TextName, values: Record<string, string | number> = {}): string {
	return TEXTS[locale()]![name].replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
}

export const percent = (done: number) => (Math.floor(done * 100) / 100).toLocaleString(locale(), { style: 'percent' });

export function size(bytes: number): string {
	const small = bytes < 1e9;
	const unit = { style: 'unit', unit: small ? 'megabyte' : 'gigabyte', maximumFractionDigits: small ? 0 : 1 } as const;
	return (bytes / (small ? 1e6 : 1e9)).toLocaleString(locale(), unit);
}

/** The languages to choose from, by name. */
export function languages(): Record<string, string> {
	const names = new Intl.DisplayNames([locale()], { type: 'language' });
	const all = LANGUAGES.map((code) => [code, names.of(code)!.replace(/^./u, (first) => first.toLocaleUpperCase(locale()))] as const);
	return Object.fromEntries(all.sort(([, a], [, b]) => a.localeCompare(b, locale())));
}
