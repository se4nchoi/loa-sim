// What's new and what's known: the landing page's Updates card. Edit by hand when something ships or a report
// comes in; newest first. Dates are YYYY-MM-DD. `points` show as bullets when a line is unfolded.
// Keep entries short: a few-word title that fits the card (~17 characters, e.g. "Character load UX") and one plain
// sentence per point saying what changed for the player (e.g. "Loading a character no longer sends you to the
// simulator page"), with no period. Group related fixes under one title with a bullet each.

export type UpdateKind = 'new' | 'improved' | 'fix';

export interface SiteUpdate {
	date: string;
	kind: UpdateKind;
	title: string;
	points?: string[];
}

export const UPDATES: SiteUpdate[] = [
	{
		date: '2027-01-01',
		kind: 'improved',
		title: 'Report system',
		points: [
			'Reports also open a post in the new loa-sim Discord, where you can discuss them',
			'Reports can include your character’s snapshots (role, CP, date); untick to leave them out'
		]
	},
	{
		date: '2027-01-01',
		kind: 'fix',
		title: 'DPS/Support roles',
		points: ['Simulator no longer auto-accepts a snapshot’s role assignment, but scores the gear to its role']
	},
	{
		date: '2026-12-31',
		kind: 'fix',
		title: 'Non-Serca Gear Part 2 Transfer',
		points: ['Aegir gear gets the same Part 2 honing as Serca gear of its item level, so its estimated CP is lower than before']
	},
	{
		date: '2026-12-31',
		kind: 'new',
		title: 'DPS/Support switch',
		points: [
			'Support classes can switch between DPS and support beside the snapshot menu',
			'Without a snapshot for that role, your current gear is scored as it',
			'The other role’s raid snapshot is kept too, when lostark.bible lists one',
			'Engravings can be changed on the Part 2 Transfer tab'
		]
	},
	{
		date: '2026-12-30',
		kind: 'new',
		title: 'Part 2 Beta',
		points: [
			'Transfer: your gear, accessories, stone, bracelet and gems converted to Part 2, with an estimated CP',
			'Simulator: refining, honing, Magick Infusion and gems on the transferred character, with next upgrades by CP',
			'Raid entry: raids open at your estimated CP, and the CP missing for the next one',
			'Snapshot menu and ↻ reload, same as the simulator page',
			'Based on the NA notice and KR live data'
		]
	},
	{
		date: '2026-12-26',
		kind: 'fix',
		title: 'Support CP',
		points: [
			'Some supports loaded as DPS, with DPS upgrades; characters now load as the role of their latest raid',
			'Play both roles? Load each build once, then switch between them in the “Snapshot on” dropdown',
			'If your support still shows as DPS, press ↻ next to that dropdown on the simulator page'
		]
	},
	{
		date: '2026-11-25',
		kind: 'improved',
		title: 'Per gold prices',
		points: [
			'Per gold mode loads your region’s market prices on its own, so honing no longer shows as nearly free',
			'Prices you typed yourself are kept, and market prices refresh once they are a day old'
		]
	},
	{
		date: '2026-11-06',
		kind: 'fix',
		title: 'CP calculation',
		points: ['Food and weapon power feast buffs no longer inflate simulated CP']
	},
	{
		date: '2026-11-04',
		kind: 'improved',
		title: 'New address',
		points: [
			'loa-sim moved to loa-sim.pages.dev; old loa-sim.vercel.app links redirect here',
			'Traffic outgrew the old host’s free plan',
			'Saved characters, runs and prices come along on your first visit through the old address'
		]
	},
	{
		date: '2026-10-26',
		kind: 'fix',
		title: 'Vambraces calc',
		points: ['Vambraces’ flat attack stats now count toward CP']
	},
	{
		date: '2026-10-24',
		kind: 'new',
		title: 'Market prices',
		points: [
			'Material prices can load current honing material and relic engraving book prices for your region from loa-buddy',
			'Undo an import any time; prices you type yourself still work'
		]
	},
	{
		date: '2026-10-21',
		kind: 'improved',
		title: 'Vambraces & books',
		points: [
			'Bracer is now called Vambraces, matching the global release, and is no longer marked as a KR preview',
			'Serca gear honing can now use Metallurgy and Tailoring: Tremor books from +12 to +19'
		]
	},
	{
		date: '2026-10-18',
		kind: 'fix',
		title: 'Simulator fix',
		points: ['Fixed simulator showing wrong engraving for saved snapshots in certain scenarios']
	},
	{
		date: '2026-10-17',
		kind: 'new',
		title: 'Character list',
		points: [
			'Reorder characters by drag and drop',
			'Pin simulations to a quick-access list for each character; pinned simulations preserve their original snapshot'
		]
	},
	{
		date: '2026-10-17',
		kind: 'new',
		title: 'Shareable links',
		points: [
			'Character links now load the character even if it is not saved in your browser',
			'Share your current simulation as a link that preserves its snapshot and changes; links expire after 30 days',
			'Sharing links replaces JSON export and import'
		]
	},
	{
		date: '2026-10-13',
		kind: 'new',
		title: 'Saved simulations',
		points: ['Save named simulations (saved to your browser)', 'Pin saved simulations to your character list for quick access']
	},
	{
		date: '2026-10-13',
		kind: 'improved',
		title: 'Honing',
		points: ['Added Hellfire books', 'Recommended strategies show average gold cost and success rate']
	},
	{
		date: '2026-10-13',
		kind: 'improved',
		title: 'Mobile',
		points: ['Price entry scrolling keeps the full accessory visible', 'Improved selector layout and accessory labels']
	},
	{
		date: '2026-10-13',
		kind: 'improved',
		title: 'Minor improvements',
		points: ['Improved price entering flow for upgrades and material inventory', 'Some mobile UI improvements']
	},
	{
		date: '2026-10-12',
		kind: 'improved',
		title: 'Faster switching',
		points: [
			'Switching snapshots is about 5× faster, with a spinner while the new one loads',
			'Suggested stone kit engravings open right away and fill in a moment later'
		]
	},
	{
		date: '2026-10-12',
		kind: 'fix',
		title: 'UI fixes',
		points: [
			'Menus on iPhone no longer stretch tall with big empty rows',
			'The snapshot menu fits on a phone screen and closes as soon as you pick',
			'The snapshot button reads "Snapshot on MM-DD" with its CP; the menu has the full names',
			'lostark.bible’s two loadouts are now "Latest bible snapshot" and "Bible best gear seen", with a lock: they follow bible and can’t be erased',
			'Astrogem Willpower and points pickers fit on one line on phones, and show each choice’s CP change'
		]
	},
	{
		date: '2026-10-12',
		kind: 'improved',
		title: 'Ark Grid sim',
		points: [
			'Max on the Ark Grid: every core Ancient with the best astrogems',
			'Max on a core: Ancient, first-tier option, best astrogems that fit its Willpower',
			'Max on an astrogem: that type maxed, without changing the core',
			'While a core is over its Willpower, Next Upgrades skips Ark Grid suggestions until you free some up'
		]
	},
	{
		date: '2026-10-12',
		kind: 'new',
		title: 'Saved snapshots',
		points: [
			'Every snapshot you load is kept in your browser; lostark.bible only keeps the latest ones',
			'Up to 8 per character (the oldest go first); the same gear at the same CP isn’t saved twice',
			'Pick or delete them from the snapshot menu under your character’s name',
			'↻ next to that menu reloads your character from lostark.bible without leaving the simulator'
		]
	},
	{
		date: '2026-10-12',
		kind: 'improved',
		title: 'Astrogem WP',
		points: ['Astrogems over the core’s Willpower can be picked; they show red and don’t count until the core can power them']
	},
	{
		date: '2026-10-12',
		kind: 'improved',
		title: 'Character load UX',
		points: ['Loading a character keeps you on the Characters tab']
	},
	{
		date: '2026-10-12',
		kind: 'fix',
		title: 'Mobile UI',
		points: [
			'Menus no longer grow as you scroll or run off the screen',
			'Max / Reset no longer jump down when the CP change appears',
			'The header and CP bar stay in place when Next Upgrades opens'
		]
	},
	{
		date: '2026-10-11',
		kind: 'new',
		title: 'CP Breakdown',
		points: [
			'? on the CP Simulator card opens a CP breakdown: base attack, each section’s bonus and its share of your CP',
			'Sections are grouped into Character, Gear and Systems, and base attack shows what +1% main stat, Weapon Power or Atk. adds'
		]
	},
	{
		date: '2026-10-11',
		kind: 'new',
		title: 'Paradise orbs',
		points: ['Paradise orbs and power can be simulated; each orb scales with its own season’s power']
	},
	{ date: '2026-10-11', kind: 'improved', title: 'Faster simulator', points: ['CP recalculates once you stop changing things, so sliders and steppers stay responsive'] },
	{ date: '2026-10-11', kind: 'fix', title: 'iPhone zoom', points: ['Tapping a field no longer zooms the page in'] },
	{ date: '2026-10-10', kind: 'new', title: 'Skin upgrades', points: ['Skins add main stat (Legendary: +2% per piece) and show up in Next Upgrades with gold prices'] },
	{ date: '2026-10-10', kind: 'new', title: 'Equipment quality', points: ['Gear quality can be simulated, with its CP and cost'] },
	{ date: '2026-10-10', kind: 'new', title: 'Gem tier swaps', points: ['Gems can be switched between T3 and T4'] },
	{ date: '2026-10-10', kind: 'fix', title: 'Gem skill icons', points: ['Guardian Knight and Asura gem skills showed the wrong icons'] },
	{ date: '2026-10-09', kind: 'new', title: 'Change budget', points: ['The Budget button adds up the gold cost of everything you’ve changed, using your material prices and bound mats'] },
	{ date: '2026-10-09', kind: 'new', title: 'Accessory rolls', points: ['Choose which roll combos All Upgrades compares (H-H, H-M, …)'] },
	{ date: '2026-10-09', kind: 'improved', title: 'Phone layout', points: ['CP stays pinned at the top, and Next Upgrades opens from the bottom'] }
];

export type IssueStatus = 'in progress' | 'planned' | 'known issue' | 'investigating';

export interface SiteIssue {
	status: IssueStatus;
	title: string;
	points?: string[];
}

// Resolved (kept here, not shown; these aren't GitHub issues):
// - 2026-10-12 "CP lower than your gear" (known issue: bible lists only two loadouts, neither may have your gear) and
//   "Pick from saved snapshots" (planned): both resolved by Saved snapshots (snapshot-history.ts).
// - 2026-10-24 "Market API" (in progress): shipped as the market price import in Material prices (loa-buddy approved).
// - Support Paradise orbs already contribute their fixed CP; remaining Paradise work concerns power progression.
export const ISSUES: SiteIssue[] = [
	{
		status: 'investigating',
		title: 'Pet ranch CP',
		points: ['Loaded pet ranch bonuses count toward CP; simulating changes to those bonuses still needs verification']
	},
	{
		status: 'in progress',
		title: 'DPS simulator',
		points: ['An experimental simulator uses encounter logs to estimate DPS changes and upgrades per gold; validating calculations and class coverage before release']
	},
	{
		status: 'planned',
		title: 'Support score',
		points: ['Compare support upgrades by their effect on buffs per gold']
	},
	{
		status: 'planned',
		title: 'Paradise items',
		points: ['Estimate Paradise power gains from Ancient item upgrades and resonance tiers instead of entering power manually']
	}
];

export const NEW_ISSUE_URL = 'https://github.com/se4nchoi/loa-sim/issues/new';
/** The loa-sim server; lands in #reports. */
export const DISCORD_URL = 'https://discord.gg/Bvdkxv49dv';
/** The footer's support button. */
export const KOFI_URL = 'https://ko-fi.com/shanzki';
