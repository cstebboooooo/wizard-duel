# Wizard Duel

A browser game: pick a wizard (Dinosaur or Shark), summon creatures with mana, and beat your rival.

- The whole game is in `index.html`. Open that file in a browser to play it.
- Creature attack speed, damage, health, mana cost, walking speed, size, armor and enemies hit per attack are in the `BOOK` list near the top of the script. Creatures of size `HEAVY` or more glow, shake the arena and get a red card. 1 health is 1 pip.
- Attacks have a wind-up (`windup`), then land on whoever is within `REACH`, so a wizard can step or Shield out of one. `ATTACK_GAP` sets the time between attacks for everyone: raise it to slow all fights down.
- When a creature takes damage and survives, it is thrown back with the health it has left. The bigger the attacker, the further the throw (`push`). If it was already winding up, its blow lands first.
- Summons and spells take time to cast (`CAST`). A wizard casts one thing at a time, and a tap during a cast lines up the next one.
- Mana trickles in very slowly (`TRICKLE`). Most of it comes from walking your wizard over shards, using the on-screen joystick, or WASD / arrow keys. Dinosaur's are fossils that lie still and grow from 1 to 3 mana unless an enemy creature tramples them; Shark's swim past in schools and are gone if missed. Both are tuned to earn about the same; the numbers are under `gather` in `BOOK`.
- Both wizards can Shield themselves (`SHIELD`) and send out a Shockwave that hurts nearby enemy creatures (`BLAST`). Both are free but have a cooldown. Shield is instant.
- Each side also has one spell: Dinosaur's Stone Hide halves the damage taken by its creatures that are out at that moment, Shark's High Tide doubles the walking speed of its creatures that are out. Cost, duration and cooldown are in `BOOK`.
- A creature is thrown all the way back to its own side after landing one hit on a wizard, even if the wizard's Shield blocks it.
- Armor (yellow pips) soaks up one whole hit per point, and a creature that loses armor isn't thrown back.
- Keyboard: 1-4 summon, Q Shield, E Shockwave, R spell.
- Live site: https://wizard-duel-peach.vercel.app

Changes saved to the `main` branch go live automatically, usually within a minute.
