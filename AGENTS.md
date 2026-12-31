# Hatke: guide for AI coding assistants

Read this first. It says what the project is, what must not break, and how to check your work.
[CONTRIBUTING.md](CONTRIBUTING.md) has setup, question format and pull request steps. [docs/BACKEND.md](docs/BACKEND.md) explains the server, messages, AI judge, sound and New Year's Eve show.

## What it is

A party game for up to 15 phones plus an optional TV screen, for Indian friends in their 20s. Live at https://hatke.sutlibomb.workers.dev. One Cloudflare Worker, one Durable Object per room, WebSockets, plain JavaScript and CSS. No framework, no build step, no database, no secret keys.

Four games: **Hatke** (rare answers win), **Sutli Bomb** (answer and pass the bomb), **Ulta Hatke** (match your friends), **Team Dive** (Hatke in two teams).

## Start

```sh
npm install
npm run dev     # http://localhost:8799, no account needed, AI judge off
npm test        # must pass before every commit; no internet needed
```

- Second player on the same computer: `/CODE?p=2`. TV: `/tv/CODE`.
- The server decides everything (timer, score, who is right). Screens only draw what `view()` in `src/game.js` sends them.

| To change | Edit |
|---|---|
| Rules, scoring, timers | `src/game.js` (no network code, so tests run it alone) |
| Connections, saving, alarms | `src/room.js` |
| Answer matching | `src/match.js` |
| AI judge | `src/judge.js` |
| Questions | `src/bank.txt`, `src/ulta.txt` |
| Phone and TV pages | `public/app.js`, `public/style.css` |
| Sounds | `public/sound.js` |
| New Year's Eve show | `public/newyear.js`, `public/song.js`, `public/ny/` |

## Decisions already made: do not undo

The owner chose each of these after trying the game. If a task seems to need one changed, ask first.

1. **The TV is only a screen.** It is never a player and never the host.
2. **Results wait for the host's Next.** No timer moves on by itself.
3. **A question never comes back in the same room,** in any game. Look-alikes count as the same question.
4. **The AI judge must never hold up a game.** If it is slow, fails or runs out, the friends' vote takes over.
5. **Phones stay quiet while the TV has sound.**
6. **No "starting with this letter" questions.** Nothing rude, and no jokes about caste, religion or politics.
7. **Never leak answers.** `view()` must not show other players' answers while a question is open, or when the bomb will burst.
8. **Everything must run on Cloudflare's free plan.** Do not add a paid service, an account or a key without asking.
9. **Keep it light.** No framework or build step, short friendly words on screen, and it must work on a 320-pixel-wide phone.
10. **Never put a copyrighted song file in the repo.** It is public. Songs play only through YouTube's own player.

## New Year's Eve show

It appears from 31 December to 6 AM on 1 January and is hidden on every other day. Rehearse with `?midnight=75` on any address (75 seconds to go).

- `newyear.js` runs the clock, the final minute and the midnight show. `song.js` plays two YouTube videos: `COUNTDOWN` from 60 seconds, `MIDNIGHT` from 12. To change a song, edit its `id`, `name` and `from` (the second to start at), and check that the video may be embedded.
- Both load 2 minutes early at volume 0, then wait paused, so an ad is over and they start at once.
- **Only one screen plays them:** the TV, else the host's phone, else a laptop that is not in a room.
- **Do not start a video muted and unmute it later** if the page is already allowed to make sound. New browsers often pause it, which leaves YouTube's play button on screen. Do not send `playVideo` again and again while it is loading either: playback can stop.
- **No browser allows sound before the first click on the site.** "Use this as the TV screen" counts as that click. If the TV address is opened directly, "Click anywhere for sound" shows and the video plays silently until then. Do not try to get around this.
- While a real song plays, the game's own beeps and notes stay off (`real()`), and the song dips under each voice. They clashed badly.
- If YouTube fails, the game's own music plays.
- The owner does not want Hindi songs in this show.

## Check your work

- `npm test` always. Add a test when you change a rule.
- Changed the server or timers: keep `npm run dev` running and run `npm run stress -- --players 15 --mode bomb --flaky` (also `hatke`, `ulta`, `team`). Look for `"problemCount":0`.
- Changed a screen: look at it at 375 and 320 pixels wide and on `/tv/CODE` at 1366 by 768, with the console open.
- Changed anything with sound or video: test in a **brand-new browser profile** too. A profile that has used the site before is allowed more, and hides autoplay bugs.
- Say plainly what you did not test.

## Sending changes

- Work on a branch and open a pull request. Do not push to `main`, and do not merge your own pull request unless the owner asks.
- Keep each pull request to one thing, and say how you tested it.
- **Merging does not update the live game.** Only the owner publishes, with `npm run deploy`. If you run it, it goes to your own Cloudflare account.
- Pull `main` first: questions are added often, and the same files change a lot.
- Never commit keys, passwords, or anyone's email, phone number or private details.
- When you change how something works, update the matching part of `docs/BACKEND.md`, and this file if a rule above changes.
