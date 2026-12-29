# Hatke

A party game for up to 15 phones, with an optional big screen. Four modes: Hatke, Sutli Bomb, Ulta Hatke, Team Dive.

- `npm run dev` runs it on this computer at http://localhost:8799
- `npm test` checks spelling matching and plays hundreds of full games at high speed
- `npm run stress -- --url <address> --players 15 --mode bomb --flaky` simulates a party (modes: hatke, bomb, ulta, team)
- `npm run deploy` puts it online on Cloudflare (free plan)

Answers that are not in the bank can be retyped or sent to a friends' vote, where friends also say how rare they are. Each phone remembers what it has played, so new rooms avoid repeats.

Questions live in `src/bank.txt` (four lines per question, most obvious answers first) and `src/ulta.txt` (one per line).
Big screen: open `/tv/ROOMCODE`. Preview the New Year countdown: `/?midnight=1`.

## Setting up on another computer

1. Install [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com).
2. `git clone https://github.com/naveen-770/hatke.git`, then `cd hatke`
3. `npm install`
4. `npm run dev`

Before you start work, run `git pull`. To share changes: `git add -A`, `git commit -m "what changed"`, `git push`.

`npm run deploy` publishes to whichever Cloudflare account is signed in on that computer (`npx wrangler login`), so only the owner's account updates the live game. Pushing to GitHub does not update it.
