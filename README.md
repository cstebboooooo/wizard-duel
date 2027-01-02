# Wizard Duel

A browser game: pick a wizard (Dinosaur, Shark, Farmer or Boulder Boy), summon creatures and cast spells with mana, and beat your rival.

Live site: https://wizard-duel-peach.vercel.app. Changes on `main` go live automatically, usually within a minute.

## Run it

```sh
pnpm install
pnpm dev      # play at http://localhost:5173
pnpm test
pnpm build
```

## Change the game

- **Try an idea without code:** press `` ` `` in the game for dev mode. Change any number while you play, then copy the share link so others can play your version.
- **Make it permanent:** every number is in `src/sim/config.ts`. In-game descriptions are written from those numbers, so they update themselves.
- **Change the rules:** `src/sim/engine.ts`. No drawing or browser code in there, so it can also run thousands of matches by itself (dev mode's balance check does).

`test/rules.test.ts` has a check for every spell, passive and way of gathering mana. When you add one, add a check there.

| Where | What |
|---|---|
| `src/sim` | The rules, the numbers, and what things say about themselves |
| `src/game` | The running match: start, pause, speed, keyboard, presets |
| `src/render` | Drawing the arena |
| `src/ui` | Menus, panels, stats, dev mode |
| `src/data` | Match history and sign-in |

## How it plays

- Mana trickles in very slowly. Most of it comes from walking your wizard over shards. Dinosaur's are fossils that lie still and grow unless an enemy creature tramples them; Shark's swim past in schools and are gone if missed; Farmer's are crops that have to ripen and then wilt; Boulder Boy's are rocks to stand beside and mine.
- Every wizard has four creatures, four spells and a passive that is always on. The casting menu switches between creatures and spells, and each spell has its own cooldown.
- Each wizard leans towards its own way of winning: Dinosaur's creatures are tough bruisers, Shark's a fast swarm, Farmer's grow over time and Boulder Boy's wall up with armor. Two creatures per side have a small ability (`trait` in the config) that fits.
- Your rival is a surprise unless you pick one on the title screen.
- Summons and spells take time to cast: half a second for each mana they cost. The wizard has to stand still and can't Shield until it's done. It casts one thing at a time, and up to five more can wait in line. Whatever is first in line waits for its mana, then starts by itself. Press the ✕ on anything in line to unqueue it.
- Attacks have a wind-up, then land on whoever is still within reach, so a wizard can step or Shield out of one.
- Shield stays up for as long as it's held, and uses 1 mana a second. There's no cooldown.
- Whack is free and does 1 damage to the nearest enemy creature or wizard, without pushing it back.
- Wizards can walk onto the rival's half to take their mana and whack them, but lose ½ health for every second there. Shield doesn't stop that.
- A creature that takes damage and survives is thrown back. The bigger the attacker, the further the throw. If it was already winding up, its blow lands first.
- Armor (yellow pips) soaks up one whole hit per point, and a creature that loses armor isn't thrown.
- A creature that hurts a wizard respawns at its own end, keeping the health it had. If Shield blocks it, it is thrown back instead.

Keys: WASD or arrows walk, `1`-`4` summon, `5`-`8` cast spells, `R` switches the menu between creatures and spells, `X` unqueues the last thing in line, hold `Q` to Shield, `C` Whack (or hold it), `E` Shockwave, `P` or `Space` pause, `F` full screen, `T` tooltips on or off, `` ` `` dev mode.

## Sign-in

Players can make a profile with a username and password (`src/data/profiles.ts`). It keeps people who share a device apart, but it lives only in that browser: it isn't real security, doesn't carry over to other devices, and a forgotten password can't be reset.

For real accounts that work on every device, follow `supabase/README.md`. Those replace the profiles; matches saved under a profile aren't moved over.
