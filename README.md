# Wizard Duel

A browser game: pick a wizard (Dinosaur or Shark), summon creatures with mana, and beat your rival.

- The whole game is in `index.html`. Open that file in a browser to play it.
- Creature attack speed, damage, health, mana cost, walking speed, size, armor and enemies hit per attack are in the `BOOK` list near the top of the script. Creatures of size `HEAVY` or more glow, shake the arena and get a red card. Each health box is worth `HP_PER_BOX`.
- When a creature takes damage and survives, it goes back to the start of its side with the health it has left.
- Mana trickles in very slowly (`TRICKLE`). Most of it comes from walking your wizard over shards, using the on-screen joystick, or WASD / arrow keys. Dinosaur's are fossils that lie still and grow from 1 to 3 mana unless an enemy creature tramples them; Shark's swim past in schools and are gone if missed. Both are tuned to earn about the same; the numbers are under `gather` in `BOOK`.
- Both wizards can Shield themselves (`SHIELD`) and send out a Shockwave that hurts nearby enemy creatures (`BLAST`). Both are free but have a cooldown.
- Each side also has one spell: Dinosaur's Stone Hide halves the damage taken by its creatures that are out at that moment, Shark's High Tide doubles the walking speed of its creatures that are out. Cost, duration and cooldown are in `BOOK`.
- A creature also goes back after landing one hit on a wizard, even if the wizard's Shield blocks it.
- Armor (yellow boxes) soaks up one whole hit per point, and a creature that loses armor isn't sent back.
- Keyboard: 1-4 summon, Q Shield, E Shockwave, R spell.
- Live site: https://wizard-duel-peach.vercel.app

Changes saved to the `main` branch go live automatically, usually within a minute.
