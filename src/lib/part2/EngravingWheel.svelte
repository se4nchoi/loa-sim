<!-- The five engraving slots as the game's Engraving tab shows them. The stone window is a picture drawn by
     scripts/engraving-wheel.mjs, which shares this viewBox and these places. -->
<script lang="ts">
	import { engravingIcon } from '../upgrade-planner/icons';
	import { MAX_BOOKS } from './sim';
	import SlotMedal from './SlotMedal.svelte';

	let { slots, active = null, class: cls = '' }: {
		slots: { id: number; name: string; books: number; level: number }[];
		/** The slot to light up. */ active?: number | null; class?: string;
	} = $props();

	const X = -660, Y = -650, W = 1320, H = 1220;
	const ORBS = [[0, -480], [446, -172], [345, 350], [-345, 350], [-446, -172]];
	const MEDALS = [[0, -190], [186, -61], [138, 133], [-138, 133], [-186, -61]];
	const place = ([x, y]: number[], width: number) => `left:${((x - X) / W) * 100}%;top:${((y - Y) / H) * 100}%;width:${(width / W) * 100}%`;
	/** From the orb's frame to the medal's ring. */
	const beam = (i: number) => {
		const [x, y] = ORBS[i], [u, v] = MEDALS[i], d = Math.hypot(u - x, v - y), at = (t: number) => `${x + ((u - x) * t) / d} ${y + ((v - y) * t) / d}`;
		return `M${at(92)}L${at(d - 58)}`;
	};
</script>

<div class="overflow-hidden rounded-sm border border-black bg-[#100d0e] pt-1.5 {cls}">
<div class="wheel" style:aspect-ratio="{W} / {H}">
	<img src="/part2-engraving-wheel.webp" alt="" width="1056" height="976" class="absolute inset-0 size-full" />
	<svg viewBox="{X} {Y} {W} {H}" class="absolute inset-0 size-full overflow-visible" fill="none" stroke-linecap="round" aria-hidden="true">
		{#each slots as s, i (i)}
			{#if s.level || active === i}
				<g class={active === i ? 'lit' : 'raised'}>
					<circle cx={ORBS[i][0]} cy={ORBS[i][1]} r="89" class="ring" />
					{#if active === i}<circle cx={ORBS[i][0]} cy={ORBS[i][1]} r="116" stroke="#ffd21f" stroke-width="5" />{/if}
					<path d={beam(i)} class="glow" /><path d={beam(i)} class="edge" /><path d={beam(i)} class="core" />
				</g>
			{/if}
		{/each}
	</svg>
	<ul>
		{#each slots as s, i (i)}
			<li aria-label="{s.name}: slot Lv. {s.level}, Relic Lv. {s.books}">
				<div class="orb" style={place(ORBS[i], 154)} title={s.name}>
					<img src={engravingIcon(s.id)} alt="" />
					<span class="name" style:max-width={i % 5 === 1 || i % 5 === 4 ? '274%' : '410%'}>{s.name}</span>
					<span class="nodes" aria-hidden="true">
						{#each { length: MAX_BOOKS } as _, n (n)}
							<svg viewBox="0 0 20 20" class:on={n < s.books}><path d="M10 0L20 10 10 20 0 10z" fill="#120a08" /><path d="M10 2.5V10H2.5z" class="a" /><path d="M10 2.5L17.5 10H10z" class="b" /><path d="M2.5 10H10V17.5z" class="c" /><path d="M10 10H17.5L10 17.5z" class="d" /></svg>
						{/each}
					</span>
				</div>
				<div class="medal" style={place(MEDALS[i], 128)} aria-hidden="true"><SlotMedal level={s.level} active={active === i} class="w-full" /></div>
			</li>
		{/each}
	</ul>
</div>
</div>

<style>
	.wheel { container-type: inline-size; position: relative; width: 100%; max-width: 30rem; margin-inline: auto; }
	.orb, .medal { position: absolute; transform: translate(-50%, -50%); }
	.orb { aspect-ratio: 1; }
	.orb > img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
	/* Seats the picture in its frame. A name wraps before it reaches the panel's edge. */
	.orb::before { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: inset 0 0 0 1px #000, inset 0 0 4px 1px #000a; }
	.name { position: absolute; bottom: calc(100% + 24%); left: 50%; width: max-content; transform: translateX(-50%); text-align: center; text-wrap: balance; font-size: 12px; line-height: 1.1; font-weight: 700; color: #ff7d38; text-shadow: 0 0 2px #000, 0 0 3px #000, 0 1px 3px #000, 0 0 6px #000; }
	.nodes { position: absolute; top: calc(100% + 8%); left: 50%; display: flex; gap: 2px; transform: translateX(-50%); }
	.nodes svg { width: 11px; height: 11px; }
	.nodes .a { fill: #57504c; } .nodes .b { fill: #47413e; } .nodes .c { fill: #36312f; } .nodes .d { fill: #292523; }
	.nodes .on { filter: drop-shadow(0 0 3px #ff4a10); }
	.nodes .on .a { fill: #ffa45c; } .nodes .on .b { fill: #ff6a22; } .nodes .on .c { fill: #f2440f; } .nodes .on .d { fill: #b52a06; }
	@container (width < 21rem) { .name { font-size: 11px; font-weight: 600; } .nodes { gap: 1px; } .nodes svg { width: 10px; height: 10px; } }
	.raised .ring { stroke: #c98a35; stroke-width: 7; } .raised .glow { stroke: #ff9a2b59; stroke-width: 22; } .raised .edge { stroke: #b9721f; stroke-width: 11; } .raised .core { stroke: #ffcf73; stroke-width: 4; }
	.lit { filter: drop-shadow(0 0 5px #ffb02e); }
	.lit .ring { stroke: #ffc24a; stroke-width: 13; } .lit .glow { stroke: #ff9a2b8c; stroke-width: 34; } .lit .edge { stroke: #ffc033; stroke-width: 18; } .lit .core { stroke: #fffbe0; stroke-width: 7; }
</style>
