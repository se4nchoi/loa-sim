import { engravingIcon } from '../upgrade-planner/icons';
import type { MenuOption } from '../upgrade-planner/sim/ui';
import { engravingName } from '../upgrade-planner/upgrades';
import { SUPPORT_ENGRAVINGS, type AccessoryRole } from './convert';
import { DEALER_ENGRAVINGS } from './cp';

/** What an engraving can be changed to: the role's own and `also` (the ones it has now), without those `taken` by the other slots. */
export function engravingOptions(role: AccessoryRole, also: number[], taken: number[]): MenuOption<number>[] {
	const choices = role === 'support' ? SUPPORT_ENGRAVINGS : DEALER_ENGRAVINGS;
	return [...new Set([...choices, ...also])].filter((id) => !taken.includes(id))
		.map((id) => ({ value: id, label: engravingName(id), iconUrl: engravingIcon(id) })).sort((a, b) => a.label.localeCompare(b.label));
}
