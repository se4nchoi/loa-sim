# KR part 2 CP formula check — 2026-12-26

The community formula holds for dealers. On 46 real part 2 characters its median error is 1.5%, 90% are within
2.8%, and the worst is 3.3%. Good enough to build on; not yet good enough to rank upgrades worth under about 1%.

`CP = scale × √(main stat × weapon power ÷ 6) × Π(1 + part)`, scale ≈ 0.001781 with the values below.

This is the same shape as `power = base × Π(1 + part)` in `cp-breakdown.ts`. The part list and values change.

## Test

- Sample: 176 public profiles from the official site, taken 2026-12-26. Authors on the official forum plus other
  characters on their rosters, so it leans towards active players. No names or raw profiles are kept.
- Compared: dealers whose gear is fully covered by the published tables (11 gems at Lv7+, five dealer
  engravings, six relic/ancient cores at 17P+). 46 characters, 20 classes, CP 2,223–14,887, item level 1725–1817.
- Left out: one build with support brand cores, and two profiles whose displayed base attack is over 5% below what their
  own gear gives (likely saved at different times).
- Only the scale was fitted. Every other number is as published.

| Model | Median error | 90% within | Worst | Within 1% |
| --- | ---: | ---: | ---: | ---: |
| Loasplit values | 1.52% | 2.75% | 3.30% | 19/46 |
| loa-compare coefficients | 1.88% | 4.54% | 5.50% | 13/46 |
| Loasplit, scaled to the displayed base attack | 1.93% | 3.43% | 5.71% | 10/46 |

Loasplit claims half of dealers within 1.0%. This check did not reach that. It uses their published averages and
rounded tables, not their calculator.

| CP | n | Median signed error |
| --- | ---: | ---: |
| under 4,000 | 8 | +2.1% |
| 4,000–6,000 | 17 | −1.5% |
| 6,000–9,000 | 13 | +0.2% |
| over 9,000 | 8 | +2.3% |

Positive = predicted too high.

Removing one part at a time (90% within): base 31.1%, honing 19.5%, engravings 11.1%, gems 10.6%, astrogems 7.3%,
Skill Power 6.0%, cores 5.3%, Skill Damage 3.1%, phase base attack 3.0%, flat base attack 2.8%. The last three are
too small in this sample to confirm.

### Assumptions in the test

- Main stat from outside gear: 66,600 (loa-compare's estimate). Using 0 or 100,000 gives a median of 1.52% or 1.38%.
- Avatars: one per slot counts, the higher one. Adding inner and outer layers together over-predicts.
- The displayed base attack is up to about 5% above the gear value on some characters. CP does not follow it.

### Not tested

- Support CP: no per-part support values are published.
- Esther weapons: none in the sample. loa-compare's +6.9% is unchecked.
- Cores under 17P, legendary cores and gems under Lv7: no published value. Gems at Lv11–12 were rare in the sample.
- One-step upgrade gains, which need the same character before and after a change.

## Values: Loasplit (dealers)

Gems, each of 11 slots; damage and haste slots give the same CP.

| Lv | Each | All 11 |
| ---: | ---: | ---: |
| 7 | 4.00% | 53.95% |
| 8 | 4.62% | 64.35% |
| 9 | 5.27% | 75.93% |
| 10 | 5.90% | 87.87% |
| 11 | 6.50% | 99.92% |
| 12 | 6.87% | 107.69% |

Engravings, relic books. Slot steps are linear from 0 to 7.

| Engraving | Books 0 | Books 4 | Books 4 + slot 7 |
| --- | ---: | ---: | ---: |
| Grudge 원한 | 18.00% | 21.00% | 26.25% |
| 마나 효율 증가 | 14.36% | 17.40% | 22.71% |
| 질량 증가 | 14.23% | 17.18% | 22.35% |
| 돌격대장 | 13.96% | 17.11% | 22.26% |
| 저주받은 인형 | 13.99% | 16.99% | 22.24% |
| Adrenaline 아드레날린 | 13.20% | 17.33% | 22.23% |
| 바리케이드 | 13.98% | 16.98% | 22.23% |
| 결투의 대가 | 14.64% | 17.43% | 22.12% |
| 타격의 대가 | 13.81% | 16.81% | 22.05% |
| 기습의 대가 | 14.48% | 17.26% | 21.95% |
| Keen Blunt 예리한 둔기 | 13.99% | 16.95% | 21.82% |
| 슈퍼 차지 | 14.82% | 17.23% | 21.44% |
| 속전속결 | 14.32% | 16.71% | 20.91% |

Honing gives Attack Amplification, summed over eight slots. Armor and belt are about a third of weapon and vambrace.

| Level | Weapon, vambrace | Armor, belt | CP, all eight slots |
| ---: | ---: | ---: | ---: |
| 5 | 364 | 120 | +11.59% |
| 10 | 767 | 255 | +24.21% |
| 15 | 1,211 | 405 | +37.83% |
| 20 | 1,830 | 609 | +56.09% |
| 25 | 2,679 | 892 | +80.49% |

Cores: all six relic 17P +21.11%, all six ancient 17P +27.66%. Three relic at 20P: Order +9.11%, Chaos +14.81%.
Per point over 17: Order +0.15%, Chaos +0.23%. Relic → ancient: Order +0.99%, Chaos +0.77%. The per-core base
used in the test, Order 2.49% and Chaos 3.99% at relic 17P, is worked back from these.

Astrogem effects count at tooltip value: level sum × rate, Boss Damage 13/120, Additional Damage 9.7/120, Attack
Power 6.5/120 % per level.

Magic Infusion: Skill Power 1.5% gives +1.89% CP. Skill Damage gives two thirds of the same Skill Power. Phase n
multiplies phase 1 lines by 0.85 + 0.15n. Phase base attack is about 0.233 × (n − 1)% on insignia and relic slots
and a third of that on accessories.

Crit, Specialization, Swiftness, mana and defenses do not count for dealers.

## Values: official

From the probability page, 2026-12-23.

| Magic Infusion line | Odds |
| --- | ---: |
| Skill Power | 4.5% |
| Skill Damage | 7% |
| Base Attack | 10.5% |
| Main stat | 18% |
| Mana, physical defense, magic defense | 20% each |

Line grades, best to lowest: 5.5 / 10.5 / 24 / 28 / 32%.

| Phase 1 line, best to lowest | Accessory | Insignia, relic slot |
| --- | --- | --- |
| Skill Power % | .5 / .37 / .18 / .15 / .11 | 1.5 / 1.11 / .56 / .45 / .33 |
| Skill Damage % | .5 / .37 / .14 / .11 / .08 | 1.5 / 1.11 / .4 / .32 / .24 |
| Base Attack | 1080 / 570 / 280 / 230 / 170 | 3250 / 1730 / 860 / 690 / 520 |
| Main stat | 5670 / 2830 / 1410 / 1130 / 850 | 17000 / 8500 / 4250 / 3400 / 2550 |

Line values are loa-compare's reading of tooltips; the odds are official.

Phase XP: 10,000 for 1→2, +1,000 per phase up to 19,000 for 10→11. Instant phase-up per infusion: 2.70% (phases
1–5), 1.80% (5–8), 1.00% (8–11).

## Sources

- loasplit.co.kr guides: combat-power, engraving-value, gem-value, ark-grid, refining-order, accessory-bracelet
- github.com/Hyunul/loa-compare: no licence, facts only, no code copied
- lostark.game.onstove.com/Probability and public character profiles

KR has a class balance patch on 2027-01-06. Recheck the values before NA launch on 2027-01-17.
