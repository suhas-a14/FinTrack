export function toPaise(value) { const number = Number(value); if (!Number.isFinite(number) || number <= 0) return null; const paise = Math.round(number * 100); return Number.isSafeInteger(paise) ? paise : null; }
export const fromPaise = paise => Number((Number(paise || 0) / 100).toFixed(2));
