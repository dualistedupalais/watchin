/**
 * Feature flags for optional adapters. Kept apart from `factory.ts` so UI code can read a
 * flag without pulling every adapter (video.js, YouTube, VK) into its bundle.
 */
export function isVkEnabled(flag: string | undefined = readVkFlag()): boolean {
	return flag === '1';
}

function readVkFlag(): string | undefined {
	const value: unknown = import.meta.env.PUBLIC_FEATURE_VK;
	return typeof value === 'string' ? value : undefined;
}

/** Enabled by default (native adapter). Set PUBLIC_FEATURE_RUTUBE=0 to disable. */
export function isRutubeEnabled(flag: string | undefined = readRutubeFlag()): boolean {
	return flag !== '0';
}

function readRutubeFlag(): string | undefined {
	const value: unknown = import.meta.env.PUBLIC_FEATURE_RUTUBE;
	return typeof value === 'string' ? value : undefined;
}
