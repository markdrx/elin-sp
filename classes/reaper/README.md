# Elin Reaper

Part of [elin-sp](../../README.md).

**Experimental.** The Reaper's rules and timings come from several hours of recorded play. It has not
been played with emulation on yet. If something looks wrong, turn the mod off with `esp off` and please report it.

## Shown at the press

- **Spiral Barrage**, all five hits
- **Chain skills:** Double Shear, Sundering Strike, Grim Strike, Death Spiral (both casts), Whipsaw, Pendulum Strike, Smite
- **Shadow skills:** Shadow Burst (both casts), Shadow Lash (all four casts)
- **Movement:** Shadow Step (both), Shrouded Escape
- **Soul Reversal:** the throw

## Not emulated

These appear one round trip later, as without the mod:

- Cable Step
- Soul Reversal's second press, the swap
- Retribution
- Shadow Reaping
- Retaliate

## Glyphs and buffs

The mod reads your glyphs and buffs by itself. There is nothing to set up.

| glyph or buff | effect the mod accounts for |
|---|---|
| Swift Shadow Burst | Shadow Burst 17 % faster, or 25 % with the upgraded glyph |
| Swift Cable Step | the next skill after Cable Step hits, 50 % more attack speed |
| Blazing Grim Strike | Double Shear 25 % faster for a few seconds after Grim Strike |
| Swift Spiral Barrage and other attack speed effects | every skill that depends on attack speed |

`esp` shows whether the Shadow Burst, Cable Step and Grim Strike glyphs are recognised.

## Good to know

- Shrouded Escape and the effect of Blazing Grim Strike were not part of the recorded play and follow the game's data.
- Only the start of Shrouded Escape is shown early. Its end comes from the server.
- Only the start of Sundering Strike and Grim Strike is shown early. Their later hits come from the server.
- The Reaper's chains depend on short buffs. When such a buff runs out at the very moment you press, nobody can tell which
  skill the server will cast. That press is then left to the server and appears one round trip later.
