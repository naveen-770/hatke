# Chirag's changes

Grouped by date, then by feature. New changes go under their date, newest first.

## 30 December 2026

### Send typed answers when time runs out (PR #5, merged)
- If the timer ends with unsent text in the box, it counts as the answer, as if Send had been tapped.
- It goes through the same checks: answer list, AI judge, friends' vote and Ulta Hatke matching.
- In Sutli Bomb, a typed answer can pass the bomb when the fuse ends, once per player on each bomb.

### Shorter Ulta Hatke list (branch `chirag`, not merged yet)
- Removed 126 of 456 prompts, leaving 330:
  - 56 were too open for people to match.
  - 51 were flat or had one obvious answer.
  - 19 repeated another prompt.

### Questions about our friend group (branch `chirag`, not merged yet)
- Added 12 Ulta Hatke prompts, such as "Who's always late?", mixed in with the rest (342 in all).

### Awards at the end of each game (branch `chirag`, not merged yet)

- The final screen, on phones and TV, now gives titles below the scores:
  - Hatke and Team Dive: 🦄 Most Hatke (most rare answers), 🐒 Copycat (most answers someone else also gave).
  - Ulta Hatke: 🧠 Ek Dimaag (most matches), 🛸 Alag Duniya (matched nobody most often).
  - Sutli Bomb: 💣 Bomb Magnet (most bombs burst on them), 🤥 Jhootha (called out by friends most).
- A title is left out if nobody earned it, if everyone would get it, or if more than three people tie.
- Counted for one game at a time, not the whole night.

### More time to answer (branch `chirag`, not merged yet)

- Time to answer each question is now 40 seconds by default (was 25).
- The host can pick 40 seconds, 1 minute or 90 seconds. The 15 and 25 second options are removed.
- Applies to Hatke, Ulta Hatke and Team Dive. Sutli Bomb has its own fuse and is unchanged.

### Change your answer until time is up (branch `chirag`, not merged yet)
- After sending, **Change answer** brings the old answer back into the box to fix or replace. **Keep this one** cancels.
- While someone is changing, the round waits for the timer instead of ending early.
- If time runs out mid-change, what is in the box replaces the old answer. An empty box keeps it.
- Applies to Hatke, Ulta Hatke and Team Dive. Sutli Bomb answers pass the bomb at once, so they cannot be changed.

## 29 December 2026

### Change question (PR #1, merged)
- The host can change a question nobody likes, up to 3 times a game.

### Crash fixes and answer matching (PR #2, merged)
- Fixed crashes from badly formed messages, and allowed one seat per connection.
- Fixed "AI is checking" staying stuck after a restart.
- Ulta Hatke counts everyday pairs, such as toothbrush and brush, as the same answer.

### AI matching in Ulta Hatke (PR #3, merged)
- The AI can join answers that mean the same. Without it, answers are matched by spelling.

### More questions (PR #4, merged 30 December)
- Added 10 questions and 30 Ulta Hatke prompts, and linked 3 look-alike questions.
