# Elin Mystic

Part of [elin-sp](../../README.md).

## Shown at the press

- **Heals:** Titanic Favor, Arun's Cleansing Touch
- **Motes:** Arun's Vitae, Arun's Tears
- **Attacks:** Sharan Bolt (every shot), Metamorphic Blast, Metamorphic Smite, Shara's Lash, Boomerang Pulse, Ancient Binding
- **Curses and control:** Volley of Curses, Contagion, Sonorous Dreams, Curse of Exhaustion, Curse of Confusion, Mire
- **Corruption Ring:** the start, the moment you let go, and the shot
- **Auras:** all four, switched on and off
- **Summons:** the four thralls, the four totems
- **Support:** Titanic Wrath, Mana Infusion, Regression, Resurrect, Vow of Rebirth, Summon: Party
- **Movement:** Teleport Jaunt, with the place it takes you to
- **Elin skills:** Soothing Presence, Horizon Run and Velik's Horn, out of combat

For skills that lock on to a target, both the aiming and the cast are shown at the press.

## Not emulated

These appear one round trip later, as without the mod:

- Command: Attack, Command: Follow
- Retaliate
- the second stage of Volley of Curses and of Regression
- Corruption Ring let go within the first instant (less than 70 ms)

## Glyphs and buffs

The mod reads your glyphs and buffs by itself. There is nothing to set up.

| glyph or buff | effect the mod accounts for |
|---|---|
| Hastened Metamorphic Smite | Metamorphic Smite 25 % faster |
| Hastened Mana Infusion | Mana Infusion 25 % faster |
| Hastened Resurrect | Resurrect 40 % faster |
| Hastened Thrall of Wrath | Thrall of Wrath 30 % faster |
| Blazing Arun's Tears | Arun's Vitae 25 % faster for a few seconds after Arun's Tears |
| Blazing Arun's Vitae | Arun's Tears 25 % faster for a few seconds after Arun's Vitae |
| Blazing Teleport Jaunt | Arun's Vitae or Thrall of Life 25 % faster for a few seconds after Teleport Jaunt |
| Aura of the Swift and other attack speed effects | every skill that depends on attack speed |

`esp` shows which of the Hastened glyphs are recognised.

## Good to know

- **Teleport Jaunt** on steep or uneven ground: the server sometimes stops you early, where your client saw a free way. You
  are then shown at the far end for an instant and put back to where the server has you.
- **Heals and buffs** still take effect when the server says so. Only the cast is shown earlier.
- **Not tested in play yet:** Vow of Rebirth, Summon: Party, Velik's Horn, every totem but Warding Totem, switching Aura of the
  Unyielding off, and Resurrect on a fallen player. They follow the same rules as the skills that were tested. If one looks wrong, please report it.
