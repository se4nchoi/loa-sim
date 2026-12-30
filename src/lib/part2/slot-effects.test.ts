import { describe, expect, it } from 'vitest';
import { SUPPORT_ENGRAVINGS } from './convert';
import { DEALER_ENGRAVINGS } from './cp';
import { slotEffect, slotEffectName } from './slot-effects';

describe('slotEffect', () => {
	it('reads the published values', () => {
		expect(slotEffect(1141, 4)).toBe('+7.5%');
		expect(slotEffect(1141, 7)).toBe('+13.15%');
		expect(slotEffect(1118, 7)).toBe('+5.25%');
		expect(slotEffect(1251, 3)).toBe('+0.9%');
		expect(slotEffect(1255, 7)).toBe('−10.5%');
		expect(slotEffectName(1141)).toBe('Crit Damage');
		expect(slotEffect(1118, 0)).toBeUndefined();
	});
	it('covers every engraving the simulator offers but Crushing Fist', () => {
		expect([...DEALER_ENGRAVINGS, ...SUPPORT_ENGRAVINGS].filter((id) => !slotEffect(id, 7))).toEqual([1236]);
	});
});
