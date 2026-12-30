<!-- The five engraving slots as the game's Engraving tab draws them: each engraving on the rim with its relic level as
     diamonds, joined to its slot's level medal inside. Drawn here: the CDN has no picture of the slots. -->
<script lang="ts">
	import { engravingIcon } from '../upgrade-planner/icons';
	import { MAX_BOOKS } from './sim';

	let { slots, class: cls = '' }: { slots: { id: number; name: string; books: number; level: number }[]; class?: string } = $props();

	const at = (i: number, radius: number) => {
		const a = ((-90 + (360 / slots.length) * i) * Math.PI) / 180;
		return { x: 50 + radius * Math.cos(a), y: 50 + radius * Math.sin(a) };
	};
	const place = ({ x, y }: { x: number; y: number }) => `left:${x}%;top:${y}%`;
</script>

<div class="@container relative mx-auto aspect-square w-full max-w-88 {cls}">
	<svg viewBox="0 0 100 100" class="absolute inset-0 size-full" fill="none" aria-hidden="true">
		<defs>
			<radialGradient id="engraving-wheel"><stop offset="0" stop-color="#4a3a2c" /><stop offset="0.55" stop-color="#241d19" /><stop offset="1" stop-color="#0d0c0c" /></radialGradient>
		</defs>
		<circle cx="50" cy="50" r="43" fill="url(#engraving-wheel)" stroke="#5b4a39" stroke-width="0.6" />
		<circle cx="50" cy="50" r="38" stroke="#6b5844" stroke-opacity="0.45" stroke-width="0.3" />
		<circle cx="50" cy="50" r="27" stroke="#6b5844" stroke-opacity="0.6" stroke-width="0.4" />
		<circle cx="50" cy="50" r="11" stroke="#6b5844" stroke-opacity="0.6" stroke-width="0.4" />
		{#each slots as _, i (i)}
			{@const a = at(i + 0.5, 11)}{@const b = at(i + 0.5, 38)}
			<path d="M{a.x} {a.y}L{b.x} {b.y}" stroke="#6b5844" stroke-opacity="0.35" stroke-width="0.4" />
		{/each}
		<path d="M50 43l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#6b5844" fill-opacity="0.55" />
		{#each slots as s, i (i)}
			{#if s.level}{@const a = at(i, 21)}{@const b = at(i, 38)}<path d="M{a.x} {a.y}L{b.x} {b.y}" stroke="#f0b542" stroke-width="1.6" />{/if}
		{/each}
	</svg>
	<ul>
		{#each slots as s, i (i)}
			<li aria-label="{s.name}: slot Lv. {s.level}, Relic Lv. {s.books}">
				<div class="absolute flex w-[30%] -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={place(at(i, 38))} title={s.name}>
					<!-- The lower names go under their diamonds, clear of the slot medals. -->
					<span class="absolute {at(i, 38).y > 60 ? 'top-full mt-3.5' : 'bottom-full mb-0.5'} left-1/2 w-max max-w-[140%] -translate-x-1/2 truncate text-center text-[11px] leading-tight font-semibold text-[#ffb35c] [text-shadow:0_1px_3px_#000] @max-[15rem]:hidden">{s.name}</span>
					<img src={engravingIcon(s.id)} alt="" class="aspect-square w-1/2 rounded-full border-2 bg-black object-cover {s.level ? 'border-[#f0b542] shadow-[0_0_10px_#f0a03080]' : 'border-[#6b5844]'}" />
					<span class="absolute top-full mt-0.5 flex gap-px" aria-hidden="true">
						{#each { length: MAX_BOOKS } as _, n (n)}<svg viewBox="0 0 10 10" class="size-2.5"><path d="M5 0.5L9.5 5 5 9.5 0.5 5z" fill={n < s.books ? '#ff6a1a' : '#2b2622'} stroke={n < s.books ? '#ffb48a' : '#5b4a39'} stroke-width="0.8" /></svg>{/each}
					</span>
				</div>
				<span class="absolute flex aspect-square w-[11.5%] min-w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-[#15110f] text-[11px] font-bold tabular-nums {s.level ? 'border-[#f0b542] text-[#ffe3a3] shadow-[0_0_8px_#f0a03080]' : 'border-[#6b5844] text-surface-400'}"
					style={place(at(i, 19))} aria-hidden="true">Lv.{s.level}</span>
			</li>
		{/each}
	</ul>
</div>
