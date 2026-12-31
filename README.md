# Hatke

A party game for up to 15 phones, with an optional TV screen. Think of an answer nobody else will. Made for Indian friends: Bollywood, cricket, khana, places, nostalgia and more.

**Play it: https://hatke.sutlibomb.workers.dev** (no app, no sign-up)

| Game | How it works |
|---|---|
| **Hatke** | Rare answers win. Say the same as a friend and you both get zero. |
| **Sutli Bomb** | Answer fast and pass the bomb before it bursts on you. |
| **Ulta Hatke** | The opposite: everyone tries to give the same answer. |
| **Team Dive** | Hatke in two teams. No repeats inside a team. |

## Play with a TV

1. Open the link on a laptop connected to the TV and choose **Use this as the TV screen**. The laptop only shows the game; it is not a player.
2. Click **Full screen with sound**. The sound now comes from the TV and the phones go quiet. Set the volume at the top left.
3. Everyone scans the QR code. The first phone to join is the host and starts the games.
4. A **How to play** card shows for the game the host picks. The first time a room plays a game, it stays up until the host taps **Let's go**.
5. After each result, the host taps **Next question** (or **Next round**) when everyone is ready.

Sent the wrong thing? Tap **Change answer** before the round ends. The round waits for the timer while you are changing it.

If time runs out while you are still typing, whatever is in the box is sent for you. In Sutli Bomb this can save you once on each bomb, under the same rules as tapping Send.

If nobody likes a question, the host can tap **Change question** on their phone, up to 3 times a game. In Sutli Bomb, tap it before the fuse is lit.

Without a TV, one phone taps **Start a new room** and shares the code.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com). No account or key is needed.

```sh
git clone https://github.com/naveen-770/hatke.git
cd hatke
npm install
npm run dev
```

Open http://localhost:8799. Everything works except the AI judge, so answers that are not on the list go to a friends' vote. To run it with the AI, see [CONTRIBUTING.md](CONTRIBUTING.md#run-it-with-the-ai-judge).

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game on your computer, without the AI |
| `npm run dev:ai` | The same with the AI judge (needs a free Cloudflare login) |
| `npm test` | Checks the rules and answer matching, and plays hundreds of full games |
| `npm run stress` | Simulates a room full of phones |
| `npm run deploy` | Publishes to the Cloudflare account signed in on your computer |

## How it is built

- **Hosting:** one [Cloudflare Worker](https://developers.cloudflare.com/workers/), with one [Durable Object](https://developers.cloudflare.com/durable-objects/) per room, on the free plan
- **Live updates:** WebSockets
- **AI judge:** Llama 3.3 70B on [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/), for answers that are not on our lists, and to match answers in Ulta Hatke
- **Phones and TV:** plain JavaScript and CSS, with no framework and no build step

More detail:

- [AGENTS.md](AGENTS.md): what an AI assistant should read before changing anything
- [docs/BACKEND.md](docs/BACKEND.md): the server, the rooms, the AI judge and why this model
- [CONTRIBUTING.md](CONTRIBUTING.md): set up, add questions, test and send a change
