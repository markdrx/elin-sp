# Elin Lancer

Part of [elin-sp](../../README.md).

## Shown at the press

- **Combos:** Combo Attack (all three hits), Shield Barrage (both hits)
- **Chain skills:** Onslaught, Spring Attack, Wallop, each also in its faster chained form
- **Attacks:** Shield Bash, Lockdown Blow, Debilitate, and Shield Counter while you hold Stand Fast
- **Shouts:** Challenging Shout, Guardian Shout, Infuriate
- **Movement:** Backstep

## Not emulated

These appear one round trip later, as without the mod:

- Stand Fast
- Leash, Master's Leash, Chained Leash
- Charging Lunge (the dash; the hit at its end is shown at once)
- Second Wind, Adrenaline Rush, Iron Will, Pledge of Protection, Menacing Wave
- Retaliate
- Shield Counter when you are not holding Stand Fast

## Glyphs and buffs

The mod reads your glyphs and buffs by itself. There is nothing to set up.

| glyph or buff | effect the mod accounts for |
|---|---|
| Hastened Challenging Shout | Challenging Shout 25 % faster |
| Blazing Shield Bash | Onslaught 25 % faster for a few seconds after Shield Bash |
| the buff from eight Combo Attack hits | the next Shield Barrage 20 % faster |
| Affirmative Backstep | Backstep costs 700 resolve instead of 800 |
| Adrenaline Rush and other attack speed effects | every skill that depends on attack speed |

`esp` shows whether the Challenging Shout and Shield Bash glyphs are recognised.

## Good to know

- Pressed without enough resolve for it, Backstep is left to the server, so nothing is shown that the server would refuse.
- Stand Fast pressed during another skill may be sent a few ms later than you pressed it. The server refuses a block that
  comes too early, and the game does not send it again.
- Only the start of Onslaught is shown early. Its later hits come from the server.
