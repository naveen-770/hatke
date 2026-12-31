# Contributing to Hatke

Thanks for helping! You don't need to know the whole code. Adding good questions is one of the most useful things you can do.

**Using an AI assistant?** Ask it to read [AGENTS.md](AGENTS.md) first. Many tools pick it up by themselves.

## 1. Set up

You need [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com).

1. Fork the repo on GitHub (the **Fork** button). If you were added as a collaborator, skip this and clone the repo directly.
2. Run:

```sh
git clone https://github.com/YOUR-USERNAME/hatke.git
cd hatke
npm install
npm run dev
```

3. Open http://localhost:8799.

No account or key is needed. The AI judge is off in this mode, so unlisted answers go to a friends' vote. The terminal may say `Binding AI needs to be run remotely`; that is expected.

**Play with several players on one computer:** start a room, then open these in separate tabs, using your room code:

- `http://localhost:8799/CODE?p=2`, `?p=3` and so on: each number is a different player
- `http://localhost:8799/tv/CODE`: the TV screen

**See the New Year countdown:** `http://localhost:8799/?midnight=75`

### Run it with the AI judge

The AI runs on Cloudflare, so this needs a free [Cloudflare](https://dash.cloudflare.com/sign-up) account. It uses your own account's free daily allowance.

```sh
npx wrangler login
npm run dev:ai
```

## 2. Find your way around

| I want to change | Look in |
|---|---|
| Questions and answers | `src/bank.txt`, `src/ulta.txt` |
| Rules, scoring, timers | `src/game.js` |
| Spelling and answer matching | `src/match.js` |
| The AI's prompt or model | `src/judge.js` |
| Connections and saving | `src/room.js` |
| Phone and TV pages | `public/app.js`, `public/style.css` |
| Sounds and music | `public/sound.js` (made in code) |
| New Year's Eve show | `public/newyear.js`, `public/song.js`, voices in `public/ny/` |
| Backgrounds | `public/scenes.js` |

[docs/BACKEND.md](docs/BACKEND.md) explains how the parts fit together.

## 3. Add questions

### Hatke, Sutli Bomb and Team Dive: `src/bank.txt`

Each question is exactly 5 lines, added at the end of the file with no blank lines inside it:

```text
@khana|Name an Indian street food
Pani Puri=Golgappa=Puchka; Samosa; Vada Pav
Dabeli; Kachori; Aloo Tikki
Ram Ladoo; Ghugni
Chhena Poda
```

- **Line 1:** `@topic|question`. Topics are `bolly`, `cricket`, `khana`, `jagah`, `itihas`, `ghar` and `world`.
- **Lines 2 to 5:** the answers, from the ones everybody says (20 points) to the rarest (100 points).
- `;` separates answers. `=` joins other names for the same answer.

The example is short to show the format. Aim for 60 to 150 answers. A question needs at least 30 to appear in Sutli Bomb.

### Ulta Hatke: `src/ulta.txt`

One prompt per line. Pick things where friends could guess the same answer, like "Best food after a night out drinking".

If a prompt is close to a question in `src/bank.txt`, link them so one room never gets both. Copy the bank question exactly:

```text
Best pizza topping | Name a pizza topping or a Domino's order
```

### Good questions

- Only correct answers. If you are not sure, leave it out.
- Fun for Indian friends in their 20s.
- Nothing rude, and no jokes about caste, religion or politics.
- Don't repeat a question that is already there.
- Don't add "starting with this letter" questions. We removed those on purpose.

You don't need to list every spelling: small mistakes are matched automatically ("chaai" is "chai"). In Ulta Hatke, simple plurals match too ("momos" is "momo"). For different words that mean the same there, like "chai" and "tea", add them to the `SAME` list in `src/match.js`.

## 4. Test

Always run this before sending a change:

```sh
npm test
```

It checks the rules and the answer lists, and plays hundreds of full games. It needs no internet or account.

| Test file | Checks |
|---|---|
| `test/match.test.js`, `test/human.test.js` | Answers the way people really type them |
| `test/rules.test.js` | Exact rules |
| `test/judge.test.js` | The AI judge, using a stand-in instead of the real AI |
| `test/music.test.js` | How the thinking music follows the timer |
| `test/evening.test.js`, `test/sim.test.js` | Whole evenings, with people leaving and rejoining |

If you changed connections or timers, also simulate a party. Keep `npm run dev` running and use a second terminal:

```sh
npm run stress -- --players 15 --mode bomb --flaky
```

The modes are `hatke`, `bomb`, `ulta` and `team`. `--flaky` drops connections at random. Look for `"problemCount":0` at the end. These rooms never use the AI, so they don't eat into the free allowance.

If you changed how something looks, check it on a phone-sized window and on the TV page.

**If you changed the TV, the sounds or a game's flow,** play a round with the TV page and two or three phone tabs open:

- Click the TV page once, because browsers block sound until then. The phones should go quiet.
- Refresh a phone and the TV in the middle of a question. Both should come back to the same place.
- In Sutli Bomb, use a card as the first move of a round.
- Keep the browser console open and look for errors. `npm run stress` only tests the server, so it can't see a broken screen.

## 5. Send your change

```sh
git checkout -b my-change
git add -A
git commit -m "Say what changed"
git push -u origin my-change
```

Then open a pull request on GitHub and say what you changed and how you tested it. Add a screenshot if it changes how something looks.

If your copy is old, get the latest first. New questions are added often.

- **Collaborators:** `git pull origin main`
- **Forks:** press **Sync fork** on GitHub, then `git pull origin main`

## Good to know

- **The TV is only a screen.** It is never a player.
- **One room, one question, once.** A question must never come back in the same room, in any game. The tests check this.
- **Results wait for the host.** Please don't add a timer that moves on by itself.
- **No song files.** The game's sounds are made in `public/sound.js`. The only audio files are our own New Year voices in `public/ny/`. Real songs play through YouTube's player, never from a copy in this repo.
- **Pushing does not update the live game.** The owner publishes it with `npm run deploy`.
- **Your own copy online:** `npx wrangler login`, then `npm run deploy`. It goes to your Cloudflare account, not the live game.
- **No secrets in the repo.** The project needs no keys, so never commit any.
- **The AI must never hold up a game.** If it is slow or fails, the friends' vote takes over. Please keep it that way.
