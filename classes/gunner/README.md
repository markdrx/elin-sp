# Elin Gunner

Part of [elin-sp](../../README.md).

## Shown at the press

- **Shots:** Blast, Burst Fire (every shot), Scattershot, Time Bomb, Arc Bomb, Balder's Vengeance
- **Arcane Barrage:** the shot and the detonation
- **Point Blank:** both stages
- **Mana Missiles:** the shot, not the charge before it
- **Movement:** Rocket Jump, Rolling Reload
- **Support:** Replenishment, the HB and ST summons

## Not emulated

These appear one round trip later, as without the mod:

- Charging Mana Missiles
- Bombardment
- Command: Recall and the other Command skills
- Retaliate

## Glyphs, gear and buffs

The mod reads your glyphs and buffs by itself. There is nothing to set up.

| glyph, roll or buff | effect the mod accounts for |
|---|---|
| Affirmative Burst Fire | a Burst Fire shot costs 10 Willpower less |
| the Burst Fire roll on the chest piece | a Burst Fire shot costs 5 Willpower less |
| Swift Blast, Swift Arcane Barrage and other attack speed effects | every skill that depends on attack speed |

No packet names the roll on your chest piece, so the mod reads it off the cost of your first Burst Fire shot. Until then
`esp` shows it as not known.

## Good to know

- **Burst Fire** gains the most: each shot starts when the last one ends, without a round trip in between.
- **Point Blank twice in a row:** the second stage needs a buff that the server gives during the first. Pressed a little too
  early, the second press waits for that buff instead of being lost.
- Without enough Willpower for a Burst Fire shot, the press is left to the server.
