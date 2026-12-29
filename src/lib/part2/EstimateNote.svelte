<!-- What the part 2 numbers assume, folded under the estimate label. A card's own rules stay on the card. -->
<script lang="ts">
	import { CP_ERROR } from './cp';
	import { SIGIL_ERROR } from './scrolls';

	const ASSUMPTIONS: { part: string; points: string[] }[] = [
		{ part: 'CP', points: [
			'The game doesn’t publish its formula. This is a community one.',
			'Checked on 109 KR characters: 9 in 10 within 3.4%, the worst 5% off.',
			'Not checked above 26,000 CP for dealers or 13,000 for supports.',
			'Based on KR before its January 6 balance patch.',
			'Item stats are the base. The other parts multiply it and share what they add together.',
			'Damage engravings too rare to measure count as a typical one.',
			'A Sidereal weapon’s bonus counts only at Elgic 4.',
			'The Ark Grid carries over. Core points are measured in lopec.kr’s simulator.',
			'Core options count the same, except a dealer’s Chaos Star.'
		] },
		{ part: 'Equipment', points: [
			'Your equipped gear is the best you own. The game takes the highest item level per slot.',
			'Where the NA and KR rules differ, KR’s are used.',
			'Refining adds 5 item level per level.',
			'A Relic item can’t be upgraded to Ancient. A new Ancient one replaces it at refine 0; honing and infusion stay on the slot.',
			'A special item’s +3, +6 or +10% raises its base stats. It’s a rare drop, so Max and Next Upgrades leave it out.',
			'Each refine level gives Ancient gear and Elgic 4 weapons one effect. A transferred item’s are taken as Low Attack Power, as on nearly all KR ones.'
		] },
		{ part: 'Raid entry', points: [
			'KR requirements from December 23, taken as the same for supports.',
			`Close: within ${CP_ERROR}% of the CP, as near as the estimate can tell.`,
			'Item level: only the item level is short. KR is dropping that requirement.'
		] },
		{ part: 'Engravings', points: [
			'Your equipped stone is your best one.',
			'Its levels fill the slots from the top down.',
			'You keep the same 5 engravings.',
			'An engraving changed in the simulator keeps the relic level of the one it replaces.',
			'Every support engraving counts the same.'
		] },
		{ part: 'Infusion scrolls', points: [
			'Accessories are quality 67 or higher. lostark.bible doesn’t list quality.',
			'Every scroll is used.',
			'Infusion and refine effect names are translated from Korean.'
		] },
		{ part: 'Sigil scroll', points: [
			'Your equipped bracelet is your best one.',
			'KR published which bracelet effects count most, not their points.',
			`The grade is fitted to bracelets KR players posted, usually within ${SIGIL_ERROR} grades (about 2% CP).`,
			'No scroll fills the new Bracelet and Halidom slots.'
		] },
		{ part: 'KR average infusion', points: [
			'From 26 Bracelets and 21 Halidoms infused in the first week.',
			'Most KR characters had neither infused yet.'
		] },
		{ part: 'Roster gems', points: [
			'Only tradeable gems seen in snapshots are loaded.',
			'This character uses the roster’s best 11.',
			'Its own bound gems fill slots until higher roster gems replace them. They aren’t fused.',
			'Event gems aren’t counted.',
			'Spares are fused into the lowest slots.'
		] }
	];
</script>

<details class="group w-fit max-w-full rounded-xs border border-amber-400/40 bg-surface-900 text-xs text-surface-200 open:w-full">
	<summary class="flex h-8 cursor-pointer list-none items-center gap-2.5 px-3 transition select-none hover:bg-surface-800 [&::-webkit-details-marker]:hidden">
		<span class="font-semibold text-amber-300">Estimate</span>
		<span>KR rules, CP ±{CP_ERROR}%</span>
		<span class="flex items-center gap-1 text-surface-400 group-hover:text-surface-100">Assumptions <span aria-hidden="true" class="transition-transform group-open:rotate-90">▸</span></span>
	</summary>
	<div class="gap-x-8 border-t border-amber-400/20 px-3 pt-3 sm:columns-2 sm:pb-3 lg:columns-3">
		{#each ASSUMPTIONS as { part, points } (part)}
			<section class="mb-3 break-inside-avoid">
				<h3 class="font-semibold text-surface-100">{part}</h3>
				<ul class="mt-1 list-disc space-y-1 pl-4 leading-relaxed text-surface-300 marker:text-surface-500">
					{#each points as point (point)}<li>{point}</li>{/each}
				</ul>
			</section>
		{/each}
	</div>
</details>
