# Margin of Error

**[Play it](https://thomasveit89.github.io/margin-of-error/)**

A troll platformer in a notebook: find the door while a petty artist redraws the level against you.

- `npm run dev` starts the game, `?level=3` jumps to a level (or use the level select, Esc)
- `npm test` plays every level with scripted players
- `npm run build` type-checks and builds to `dist/`

Every push to `main` is tested and then published to GitHub Pages.

## Adding a level

Levels live in `src/levels.ts`. `setup` places things, `update` runs 120 times a second and springs traps
(`w.once('name', condition, () => w.erase(300, 400))`). `w.mem` survives deaths within a level.

House rules: every trap behaves the same each time, any change between attempts is announced by a
note, and every level gets a test in `test/levels.test.ts` that proves it can be beaten.
