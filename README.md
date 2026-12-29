# Hatke

A party game for up to 15 phones, with an optional big screen. Four modes: Hatke, Sutli Bomb, Ulta Hatke, Team Dive.

- `npm run dev` runs it on this computer at http://localhost:8799
- `npm test` checks spelling matching and plays hundreds of full games at high speed
- `npm run stress -- --url <address> --players 15 --mode bomb --flaky` simulates a party (modes: hatke, bomb, ulta, team)
- `npm run deploy` puts it online on Cloudflare (free plan)

Questions live in `src/bank.txt` (four lines per question, most obvious answers first) and `src/ulta.txt` (one per line).
Big screen: open `/tv/ROOMCODE`. Preview the New Year countdown: `/?midnight=1`.
