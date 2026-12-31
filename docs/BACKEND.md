# How the backend works

## The big picture

```mermaid
flowchart LR
  P[Phones] <-->|WebSocket| W[Worker<br/>src/index.js]
  T[TV screen] <-->|WebSocket| W
  W <--> R[One Room per party<br/>src/room.js]
  R <--> G[Game rules<br/>src/game.js]
  R <--> S[(Room storage)]
  R -->|unlisted answers only| J[AI judge<br/>src/judge.js]
  J <--> A[Workers AI<br/>Llama 3.3 70B]
```

The server decides everything: the timer, the scores and who is right. Phones and the TV only draw what the server sends them.

| File | Job |
|---|---|
| `src/index.js` | Entry point. Creates rooms, passes WebSockets to the right room, serves the files in `public/` |
| `src/room.js` | One party: its connections, storage, timers and calls to the AI |
| `src/game.js` | All the rules and scoring. No network code, so tests can run it on its own |
| `src/match.js` | Reads the question bank and matches typed answers, spelling mistakes included |
| `src/judge.js` | The AI judge |
| `src/bank.txt` | Questions and answers for Hatke, Sutli Bomb and Team Dive |
| `src/ulta.txt` | Prompts for Ulta Hatke |
| `public/app.js` | The phone and TV pages |
| `public/sound.js` | Every sound, made in code |
| `public/newyear.js` | New Year's Eve clock, countdown and midnight show |
| `public/scenes.js` | Background drawings: a tall one for phones and a wide one for TVs, per game |
| `wrangler.jsonc` | Cloudflare settings |

There is no separate database and there are no secret keys. The AI is reached through a binding (`env.AI`), so Cloudflare handles the access.

## Rooms

- `POST /api/new` picks a free four-letter code and creates the room.
- `/ws/CODE` opens the WebSocket. The Worker finds the room with `env.ROOM.idFromName(code)`, so the same code always reaches the same Durable Object.
- After every change, the room saves its whole state under one key (`s`) and sends each screen its own view. The message does not wait for the save to reach the disk, so a slow save does not slow the game. If the server crashed at that moment, the last second or so of play could be lost.
- Timers use the Durable Object alarm. `nextWake()` in `game.js` says when the next thing should happen.
- WebSocket hibernation lets a quiet room sleep without dropping anyone.
- A room is deleted after 6 hours without activity, once nobody is connected.

### Protection against party problems

- **A phone locks or loses signal:** it reconnects by itself. A random token saved on the phone gives it back the same player and score.
- **A phone gets a slow route:** between questions, a phone or TV with slow replies tries three spare connections and moves to the fastest. If none is better, it tries again less and less often.
- **Results and How to play stay up:** after each question or blast, and the first time a room plays a game, there is no timer and the room waits for the host's `next`.
- **A phone is locked when Sutli Bomb starts:** its player, or a late friend, still gets in with full lives until the first bomb bursts. After that, newcomers join as a bhoot.
- **An answer is refused near the end:** the timer goes back up to 8 seconds so the player can try again, but a question never runs more than 10 seconds over.
- **The host disappears:** anyone can press the host buttons until the host is back.
- **Cheating:** `view()` in `game.js` builds a separate view for each player. It never includes other players' answers while a question is open (teammates excepted) or when the bomb will burst.
- **Echo from many phones:** while a TV with its sound on is connected, the room sends `loud: true` and the phones stay quiet, except for a beep on your bomb turn or a rejected answer. If the TV goes away, the phones make the sounds again.
- **Different clocks:** each phone measures its offset from the server, so countdowns match.
- **Flooding:** each connection may send about 10 messages a second, with short bursts of 30.

### Messages

Messages are JSON, with the type in `t`.

| Phone sends | Meaning |
|---|---|
| `join` | Enter the room. `{tv: true}` joins as a screen, not a player |
| `sync` | Measure the clock difference |
| `snd` | Sent by the TV: whether its sound is on |
| `set`, `team`, `start`, `lobby`, `next`, `swap`, `kick`, `leave` | Room and host controls |
| `answer`, `keep`, `vote` | Answer, ask for a friends' vote, vote |
| `typing` | What is in the box but not sent. If time runs out, the room sends it as the answer. With `edit`, the player is changing a sent answer, and the round does not end early. Nobody else is shown it |
| `jhooth`, `card`, `phoonk`, `cat` | Sutli Bomb: challenge, use a card, shorten the fuse, pick a category |
| `emo` | Send a reaction |

| Server sends | Meaning |
|---|---|
| `state` | Everything this screen may see. Sent after each change |
| `you` | Your player id |
| `toast` | A short message for one player |
| `emo`, `sync`, `fatal` | A reaction, the clock reply, or the reason you were disconnected |

## How an answer is checked

```mermaid
flowchart TD
  A[Player types an answer] --> B{On our list?}
  B -->|yes, instant| C[Accepted with its points]
  B -->|no| D{Is the AI available?}
  D -->|no| F[Try again, or ask friends to vote]
  D -->|yes| E{AI verdict}
  E -->|fits| C
  E -->|does not fit| F
  E -->|slow or failed| F
```

**1. Our list.** `matchAnswer()` in `src/match.js` changes the many ways of typing Hindi in English letters into one shape, so "Dilwaale" matches "Dilwale". It also allows small typing mistakes, other names for the same thing, and the start of a long name when only one answer fits. Most answers stop here and never reach the AI.

**2. The AI judge,** only for answers that are not on the list.

**3. Friends' vote.** Friends decide whether it counts and how rare it is.

In **Sutli Bomb** the bomb moves on at once and the AI checks in the background. If it says no, the bomb comes back. In **Ulta Hatke**, when time is up, our own lists join answers they know are the same (aam and mango). Then one call asks the AI about the rest. It can only join answers, and never two that our lists have as different answers (Coke and Pepsi). If the AI has not replied in 1.5 seconds a second call goes out, and after 4 seconds the game scores without it. When the lists already settle every answer, the AI is not asked. With two players both always score the same, so they get one shared result ("2 out of 7 matched") instead of a tie.

| Rarity | Points |
|---|---|
| 1. Sabko pata hai | 20 |
| 2. Theek hai | 40 |
| 3. Hatke! | 70 |
| 4. Ekdum hatke! | 100 |

The last question is worth triple in Hatke and Team Dive.

## The AI judge

**Model:** `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (Meta's Llama 3.3 70B), hosted by Cloudflare.

**How it is connected.** `wrangler.jsonc` contains `"ai": { "binding": "AI" }`, and the room creates `new Judge(env.AI)`. The call itself is one line in `src/judge.js`:

```js
this.ai.run(MODEL, { messages: messages(q, typed), max_tokens: 120, temperature: 0 });
```

**What it is sent.** The rules, the question, a few answers from our list for three of the four rarity levels, and what the player typed. No names, scores or room codes.

**What it replies.** Short JSON, which `parseVerdict()` checks before the game uses it:

```json
{ "fits": true, "rarity": 4, "name": "Chhena Poda", "why": "sweet from Odisha" }
```

If the corrected name turns out to be on our list, our own rarity is used instead of the AI's.

### It must never stop the game

| Risk | What happens |
|---|---|
| The AI is slow | After 5 seconds (2.8 in Sutli Bomb) the game stops waiting and friends decide |
| The AI fails 3 times in a row | It is switched off for 1 minute in that room |
| The free daily allowance runs out | It is switched off for 15 minutes in that room, then tried again |
| One room uses too much | At most 600 checks per room, until the room is reloaded from storage |
| One player keeps guessing | At most 4 checks per question (3 in Sutli Bomb) |
| The same answer is typed again | The earlier verdict is reused |
| A player types orders to the AI | The prompt says a typed answer is never an instruction, and obvious attempts are refused before they reach it |
| The AI is wrong | The player can still ask friends to vote, or send it anyway in Sutli Bomb |

### Why this model

In December 2026 we tested models on Cloudflare with 55 tricky answers: rare but correct, off topic, made up, and Hinglish.

| Model | Correct | Usual time | Slowest 5% |
|---|---|---|---|
| **Llama 3.3 70B** | **52 of 55** | **1.1 to 1.2 s** | 2.2 to 4.4 s |
| Gemma 4 26B | 51 to 52 | 1.5 s | 3.8 to 48 s |
| GPT-OSS 120B | 48 | 1.7 s | 6.2 s |
| GLM 4.7 Flash | 45 | 1.0 s | 1.9 s |
| Qwen 3.8 27B | 41 | 4.0 s | 12.1 s |

With the final prompt, Llama 3.3 70B got 53 of 55. It still makes mistakes: it rejected Guddu, a real Shah Rukh Khan film, and accepted tarbooz as a vegetable.

Running on Cloudflare also means no extra account, key or server.

### Limits and cost

When this was written, Cloudflare's free plan gave 10,000 "neurons" (its unit of AI use) a day, resetting at 5:30 AM IST. One check used roughly 10, so expect somewhat under 1,000 checks a day, shared by all rooms. After that the game carries on with the friends' vote. Check [Cloudflare's current pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

### Changing the model or the prompt

Both are at the top of `src/judge.js`. To use another provider, pass `Judge` any object with the same `run(model, options)` method. Keep one rule: when in doubt, return `null`, and the friends' vote takes over.

## Sound

Every sound is made in code by `public/sound.js`; the only audio files are the New Year voices in `public/ny/`.

- **The TV plays the sounds.** It tells the room with `snd` once its sound is on, and the room sends `loud` to the phones so they stay quiet. A browser only allows sound after a click, so until someone clicks the TV page the phones keep playing their own sounds.
- **Volume** is set on the TV and remembered in that browser. A limiter keeps many sounds at once from distorting.
- **Thinking music** asks `pace()` how rushed to be before every note. It speeds up over the last 10 seconds, eases back down if the timer is extended, and holds steady once everyone has answered.
- **Reactions** each have a sound on the TV. When three people (two in a small room) send the same one within 2.5 seconds, it becomes an emoji storm.
- **Players** each get their own short tune for joining and locking in an answer.

To add a sound, write a function in `kit()` and call it from `public/app.js` with `play('name')`, which only plays on the TV.

## Remembering played questions

**In one room, a question is never asked twice,** whichever games you play. The room keeps every question it has asked in `s.done`, which is never trimmed.

- If the chosen topics run out, questions from the other topics come in, and the host is told.
- If a game has no new questions left, it won't start. If they run out in the middle of Sutli Bomb, whoever has the most lives wins.
- Look-alikes count as one question. In `src/ulta.txt`, `Best pizza topping | Name a pizza topping or a Domino's order` links an Ulta Hatke prompt to a question in `src/bank.txt`, so a room only gets one of them.

**In a new room,** the phones help. Each phone keeps short ids of the questions it has played and sends them when it joins. The new room leaves those for last, oldest first.

## New Year's Eve

`public/newyear.js` runs in the browser only and hides itself except from 31 December (24 hours before midnight) to 6 AM on 1 January.

- **Clock:** midnight is in the device's own time zone. In a room the time comes from the server, so every screen counts together.
- **Order:** banners and voices at 60, 30, 10, 5 and 1 minutes; a full-screen final minute (only the last 10 seconds if a question is open); 75 seconds of fireworks.
- **Hold:** the host cannot start a question that could still be open when the final minute begins, so the music starts on time.
- **Fireworks from phones:** a tap sends the normal `emo` message, and the TV draws it as a firework with that player's name.
- **Voices:** recorded clips in `public/ny/` (made with Deepgram Aura on Workers AI; four voices, a to d, count together). The page trims the silence and evens out the loudness. If a clip has not loaded, the device's own speech voice is used.
- **Songs:** `public/song.js` plays two songs in YouTube's own player, one in the final minute and one from midnight. Only one screen plays them: the TV, else the host's phone, else a laptop that is not in a room. Both load 2 minutes early at volume 0 and wait paused, so they start at once. Until someone has clicked the page, browsers allow no sound, so the video plays silently and the screen asks for a click. While a song plays, the game's own notes and beeps stay off and the song dips under each voice. No song file is in this repo. If YouTube is blocked, slow or showing an ad, the game plays its own music.
- **Rehearse:** add `?midnight=70` to any address to start with 70 seconds to go.
