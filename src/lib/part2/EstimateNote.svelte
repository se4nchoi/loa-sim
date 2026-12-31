<!-- What the part 2 numbers assume, folded under the estimate label. A card's own rules stay on the card. -->
<script lang="ts">
	import { CP_ERROR, MIN_STAT_LEVEL } from './cp';
	import Part2Fold from './Part2Fold.svelte';
	import { SIGIL_ERROR } from './scrolls';

	const ASSUMPTIONS: { part: string; points: string[] }[] = [
		{ part: 'CP', points: [
			'The game doesn’t publish its formula. This is a community one.',
			'Checked on 168 KR characters: 9 in 10 within 3.4%, the worst 5% off.',
			'Not checked above 26,000 CP.',
			'Based on KR before its January 6 balance patch.',
			'Item stats are the base. The other parts multiply it and share what they add together.',
			'Damage engravings too rare to measure count as a typical one.',
			'A Sidereal weapon’s bonus counts only at Elgic 4.',
			`No estimate while a part 2 item is below ${MIN_STAT_LEVEL}, as with an early Sidereal weapon.`,
			'The Ark Grid carries over. Core points are measured in lopec.kr’s simulator.',
			'Core options count the same, except a dealer’s Chaos Star.'
		] },
		{ part: 'Equipment', points: [
			'Your equipped gear is the best you own. The game takes the highest item level per slot.',
			'Where the NA and KR rules differ, KR’s are used.',
			'Aegir gear gets the honing of Serca gear at the same item level, as on KR characters: +20 with advanced 40 becomes +11.',
			'Refining adds 5 item level per level.',
			'A Relic item can’t be upgraded to Ancient. A new Ancient one replaces it at refine 0; honing and Magick Infusion stay on the slot.',
			'A special item’s +3, +6 or +10% raises its base stats. Max uses +10%. It’s a rare drop, so Next Upgrades leaves it out.',
			'Each refine level gives Ancient gear and Elgic 4 weapons one effect. A transferred item’s are taken as Low Attack Power, as on nearly all KR ones.'
		] },
		{ part: 'Raid entry', points: [
			'KR requirements as of December 30, taken as the same for supports.',
			`Close: within ${CP_ERROR}% of the CP, the estimate’s usual error.`
		] },
		{ part: 'Engravings', points: [
			'Your equipped stone is your best one.',
			'Its levels fill the slots from the top down.',
			'You keep the same 5 engravings.',
			'A changed engraving keeps the relic level of the one it replaces.',
			'Every support engraving counts the same.',
			'The slot menu’s effect values are from Namuwiki. The CP estimate doesn’t use them.'
		] },
		{ part: 'Magick Infusion Scrolls', points: [
			'Accessories are quality 67 or higher. lostark.bible doesn’t list quality.',
			'Every scroll is used.',
			'An accessory with only one graded effect becomes silver. The rules only list pairs.',
			'Names of Magick Infusion and refine effects are translated from Korean.'
		] },
		{ part: 'Sigil Magick Infusion Scroll', points: [
			'Your equipped bracelet is your best one.',
			'KR published which bracelet effects count most, not their points.',
			`The grade is fitted to 39 bracelets KR players posted, usually within ${SIGIL_ERROR} grades (about 2% CP).`,
			'No scroll fills the new Bracelet and Halidom slots.'
		] },
		{ part: 'KR average Magick Infusion', points: [
			'From 26 Bracelets and 21 Halidoms infused in the first week.',
			'Most KR characters had neither infused yet.'
		] },
		{ part: 'Roster gems', points: [
			'Only gems seen in snapshots are loaded.',
			'This character uses the roster’s best 11.',
			'Its own bound gems fill slots until higher roster gems replace them. They aren’t fused.',
			'Event gems count as bound.',
			'Spares are fused into the lowest slots.'
		] }
	];
</script>

<Part2Fold id="estimate" title="Estimate" note>
	{#snippet aside()}KR rules, CP usually ±{CP_ERROR}%{/snippet}
	<!-- Scrolls inside, so the numbers below stay near the top. -->
	<div class="-mr-2 max-h-56 overflow-y-auto pr-2 text-xs">
		<div class="gap-x-8 sm:columns-2 lg:columns-3">
			{#each ASSUMPTIONS as { part, points } (part)}
				<section class="mb-3 break-inside-avoid">
					<h3 class="font-semibold text-surface-100">{part}</h3>
					<ul class="mt-1 list-disc space-y-1 pl-4 leading-relaxed text-surface-300 marker:text-surface-500">
						{#each points as point (point)}<li>{point}</li>{/each}
					</ul>
				</section>
			{/each}
		</div>
	</div>
</Part2Fold>
