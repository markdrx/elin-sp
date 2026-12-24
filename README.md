# elin-sp 0.22.0

Skill prediction ("ping remover") for **Elins**, for TERA Toolbox.

Your skills show the moment you press them instead of waiting for the server, so they chain as if you had almost no
ping. The higher your ping, the bigger the difference.

## Classes

| class | tested | skill list |
|---|---|---|
| Lancer | Thousands of casts in real fights with the older stand-alone mod, lancer-sp, and about 3,000 casts in live play with this one. | [Lancer](classes/lancer/README.md) |
| Gunner | Every covered skill at a training dummy. Not yet in real fights. | [Gunner](classes/gunner/README.md) |
| Mystic | More than 400 casts in live play, including heals on other players and a real fight. | [Mystic](classes/mystic/README.md) |
| Priest | Nearly 180 casts in live play, heals on another player included, after more than 400 checked against recorded play. Not yet in real fights. | [Priest](classes/priest/README.md) |
| Warrior | Live play in dungeons and at a training dummy. In the last session checked, all 452 shown casts were confirmed by the server. | [Warrior](classes/warrior/README.md) |
| Berserker | 935 casts in live play, charged skills and Axe Block included, all confirmed by the server. Overwhelm's dash not yet tested in play. | [Berserker](classes/berserker/README.md) |
| Slayer | More than 1,100 casts in live play, at a training dummy and in three boss fights, all confirmed by the server. | [Slayer](classes/slayer/README.md) |
| Reaper | **Experimental.** Checked against recorded play only. | [Reaper](classes/reaper/README.md) |

On any other character the mod does nothing.

## Buffs shown at once

When a skill is certain to give you a buff, you see the buff as soon as the server gives it, not one round trip later. The mod
also counts it for your next presses, such as a skill the buff makes faster. If the server does not confirm the buff, it is taken off again.

**This part is new.** So far it has been played on the Warrior only. For the other classes it was checked against recorded play. If a buff looks
wrong, type `esp buffs off` and please report it: the rest of the mod works as before.

## Install

You need TERA Toolbox for **patch 115**.

1. Close the game and Toolbox.
2. Remove or disable every other skill prediction mod, such as osto-pr, ping-remover, skill-prediction or ngsp.
   That includes lancer-sp, which this mod replaces.
3. Unzip, and put the `elin-sp` folder into Toolbox's `mods` folder.
4. Start Toolbox and the game, log in, and type `esp` in the Toolbox chat channel (`/8`). It should say "on" and name
   your class.

The first few skills after login can feel less smooth while the mod measures your connection.

**Updating:** Toolbox installs new versions by itself when it starts, and your settings stay. To stop that, set `disableAutoUpdate` to
`true` in `module.config.json` in the mod's folder. If the file is not there, create it with `{ "disableAutoUpdate": true }`.

Versions before 0.22.0 do not update themselves: replace the old `elin-sp` folder with the new one once. To keep your settings, copy
`module_settings.json` over from the old folder.

## Commands

Type these in the Toolbox chat channel (`/8`), or in any other chat with a `!` in front.

| command | what it does |
|---|---|
| `esp` | shows the status, your class, attack speed and ping |
| `esp on`, `esp off` | turns the mod on or off |
| `esp buffs on`, `esp buffs off` | buffs shown at once, on or off |

## Good to know

- The mod only shows what **you** press. It never presses skills for you. If the server refuses a press that came a moment
  too early, the mod sends it once more.
- The server still decides damage, hits, cooldowns and whether a skill is cast. If it disagrees with what you were shown,
  your screen is corrected.
- A few skills are not covered and work as they do without the mod. Each class page lists them.

## Problems

| what you see | what to do |
|---|---|
| "inactive", with the name of a mod | disable that mod and restart Toolbox |
| "not in game" while you are playing | go back to character selection and log in again. If that does not help, your Toolbox is for another patch |
| "other character" | this race or class is not covered |
| round trip "not measured yet" | use a few skills |
| skills often start and vanish | your connection is probably unstable: raise `margin` to 6 or 10 (see Settings) |
| a buff appears and vanishes again | type `esp buffs off` and please report the skill and the buff |
| anything else | type `esp off`. If that cures it, please report it |

When you report a problem, please include your class, the skill, the skill you used right before it, and what `esp` shows.
Reports from players with more than 40 ms ping are especially useful.

## Settings

The defaults suit most connections. To change them, close the game and Toolbox, then edit `module_settings.json` in the
mod's folder. Toolbox creates that file the first time you close it with the mod installed.

| setting | default | meaning |
|---|---|---|
| `enabled` | `true` | the same as `esp on` and `esp off` |
| `margin` | `3` | extra wait in ms before one skill cancels another |
| `autoMargin` | `true` | raises the margin by itself when your ping varies |
| `maxHold` | `40` | the longest the mod may hold back a press that comes too early, in ms. A press that needs longer shows late, as without the mod |
| `cooldownComp` | `true` | shortens cooldowns by your ping, so you can press a skill as soon as the server accepts it |
| `correctPosition` | `true` | moves your character to the server's position when the two differ after a skill |
| `buffs` | `true` | the same as `esp buffs on` and `esp buffs off` |

## Privacy

The mod keeps no logs, collects nothing and sends nothing anywhere. The only file it writes is its own settings file.
To look for updates, Toolbox downloads the file list of this mod from GitHub when it starts.
