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
