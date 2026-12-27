# Ball game: design

Working title only. The name is still to be chosen.

Items marked **(proposed)** were filled in by Claude and need the owner's approval. Everything else came from the owner or from the hackathon rules.

## Intent

A simple, replayable physics game for a Cloud9 event booth, entered in Category 3 (Event Mini Game) of Cloud9 x JetBrains: Sky's The Limit 2026. The aim is to win the category.

Deadline: January 13, 2027, 12:30 AM GMT+5:30 (January 12, 11:00 AM PT).

## The game

The player is a ball in a 2D side view. The land has sharp mountains, slopes and plateaus, in the spirit of hill climbing games. The player sets an angle, the ball jumps, flies in an arc and keeps its momentum. It smashes through buildings, collects small gold balls (coins) and reaches a star.

### Jumping

- Power is the same on every jump. It only changes when the player buys a power upgrade.
- Hold to swing the aim, release to jump. The angle is the main skill.
- The aim swings from flat to straight up and back down, repeating until release. **(proposed)**
- Pressing on the left or right side of the ball chooses the direction, so a player in a valley can go back. The arrow keys do the same. **(proposed)**
- A cancel button in each top corner drops the aim without jumping, so either hand can reach one.
- The ball can jump only while touching a surface. **(proposed)**

### Terrain sets the angle

| Terrain | What it asks for |
|---|---|
| Tall, sharp mountain shaped like an upside-down V | A steep angle |
| Wide gap | About 45 degrees |
| Building | A low, fast hit |
| Peak beyond base power | A power upgrade, or another route by a plateau or bounce |

### Places

Each place changes how the ball moves. The dashed path always includes the place's effects.

| Place | Ball movement |
|---|---|
| Grass hills | Medium bounce. Grass slows a rolling ball steadily. Blades bend as the ball passes. |
| Windy canyon | Higher bounce on rock. A steady wind pushes the ball in the air. Its direction and strength are shown. |
| Ice peaks | Low friction. The ball slides far and holds only gentle slopes. |

### Difficulty

| Mode | Path shown before a jump |
|---|---|
| Easy | Full dashed path, up to the first contact |
| Medium | First half of the path |
| Hard | None |

### Upgrades

Bought with coins between levels. Each has 3 steps, which cost 2, 3 and 4 coins. **(proposed)**

| Upgrade | Effect |
|---|---|
| Power | Longer, higher jumps |
| Weight | Breaks buildings more easily, but flies shorter |
| Bounciness | Rebounds more |
| Friction | Sticks to steeper slopes instead of sliding |

### Powerups

The five powerups came from the owner, who also decided that players collect them during the run.

| Powerup | Effect |
|---|---|
| Powerball | The next jump goes about 40% farther |
| Double jump | Tap once more in the air to jump again |
| Rewind | Go back to where the last jump started. The jump still counts. |
| Super bounce | The next landing throws the ball back up at almost full speed |
| Super speed | A burst of speed in the direction the ball is moving |

- The player collects them during the run by touching them. They float in the level, usually off the easy route.
- The ball holds one at a time. A new one replaces it. **(proposed)**
- One button uses it: a button on phones, the space bar on computers. Double jump is used by tapping the side to jump toward, or with the space bar. **(proposed)**
- Using one costs no score. The second jump of a double jump does not count as a jump. **(proposed)**
- Upgrades last for the whole session. Powerups are used once and are lost when the level ends. **(proposed)**
- The dashed path includes Powerball. **(proposed)**
- Every level can be finished without powerups. **(proposed)**

### Score

**Final score = value of coins left - jump penalty.** Spending coins lowers the score.

- Starting values: a coin is worth 100 and a jump costs 25. Playtests will tune these. **(proposed)**
- The score cannot go below zero. **(proposed)**
- If time runs out before the star, the coins from that level are lost. This makes the star matter without changing the formula. **(proposed)**
- Ties go to fewer jumps, then to the faster time. **(proposed)**

### One session (proposed)

1. Title screen. When idle, the game plays itself to attract people.
2. Choose Easy, Medium or Hard.
3. Three levels, at most 60 seconds each, with a 10-second shop after levels 1 and 2. This is 3 minutes 20 seconds at most, which is over the 3-minute limit for this category. How to bring the longest run under 3 minutes is still open.
4. Score screen: coins, jumps, score and rank. Enter three initials.
5. Automatic return to the title after 30 seconds without a touch. Coins, upgrades and score all reset.

Levels are fixed and hand-made, so every player gets the same challenge. Level 1 teaches the jump, level 2 adds buildings, and level 3 has the tall peaks.

### Leaderboard (proposed)

- Saved on the booth machine. No internet is needed.
- A separate board for each difficulty.
- A second browser window shows the board on another monitor and updates live.
- Staff reset the boards by holding R for three seconds in the second window, then confirming.
- Only runs that start from level 1 are ranked. Levels 2 and 3 open for practice once someone on that computer reaches them.

## Goals

- A new player understands the game within about 5 seconds, without a tutorial.
- A session ends in under 3 minutes and resets cleanly.
- Every level can be finished with no upgrades.
- The game stays smooth over hours of repeated play.
- Judges can play it from a link.

## Not included

Online play, accounts, a level editor, random levels and story.

## What would make it a failure

- The dashed path does not match the real flight.
- The ball gets stuck with no way out.
- Buying upgrades is always right, or never right.
- It looks like a prototype.

## Constraints

- At least one JetBrains tool must be used. WebStorm is the choice, ideally with Junie or Air on some features.
- The owner chooses the idea, directs the work, and reviews and playtests every build. AI may write most of the code.
- All art, names and sound must be original or properly licensed. No Riot content.
- Cloud9 and JetBrains logos may appear, but must not suggest endorsement.
- The repository must be public with an open-source license.
- The video must be public on YouTube and under 3 minutes.

## Approaches

| Approach | Trade-off |
|---|---|
| **Phaser + Planck, in WebStorm (chosen)** | One-click play, easy to test in a browser, full control of physics. Level tools must be made by hand. |
| Godot, in Rider | Good built-in physics. Web export is less predictable. |
| Unity, in Rider | Strongest tools. Heavy setup and loading. |

The owner chose Phaser. Physics runs in Planck, which is separate from Phaser's own physics, so that steps stay fixed and building stacks behave well.

## How it is built (Claude's calls)

- TypeScript, Phaser for drawing, sound and input, Planck for physics, and Vite for building.
- Parts, each separate and testable: physics world, aim and path preview, levels as data, buildings, upgrades, scoring, session flow, leaderboard storage, screens.
- Physics runs at a fixed step. The path preview uses the same step calculation as the real flight.
- Buildings are stacks of blocks that break when hit hard enough. Debris is limited and cleared to keep the game smooth.
- If the ball stays below a small speed, it is brought to rest. If it falls off the level, it returns to its last resting place and the jump still counts.
- The game runs from a hosted link and from local files served on the booth machine.

## Checks

- The previewed path matches the real flight up to first contact, for many angles and power levels.
- An automatic player finishes every level with the base ball.
- Scoring, spending, time-out and reset rules have tests.
- A long automatic run of repeated sessions shows no slowdown and no leftover state.
- The owner playtests each build, and a few new players try it without help.

## Build order

1. Ball, one hill, aim and dashed path. Done.
2. Start page. Done; the owner will return to its look later.
3. Realistic ball movement for the three places. Done; still to be tuned by playing.
4. Level 1: buildings, coins, star and score. Done.
5. The five powerups. Done.
6. Upgrades, shop, and levels 2 and 3. Done; prices and strengths still to be tuned by playing.
7. Session flow, leaderboard and second screen. Done.
8. Art, sound and idle play.
9. Long-run test, hosting, video and write-ups.

## Left to the builder

Exact physics values, level layouts, colors, sounds and animation, all subject to the owner's review.
