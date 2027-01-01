# You Don't Know Ball: design

The owner chose this name on December 30, 2026. Until then the game was called Beat the Arc, and its web address still is.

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
- Pressing on the left or right side of the ball chooses the direction, so a player in a valley can go back. On a keyboard, A jumps left and D jumps right. The arrow keys do the same.
- Settings on the start page change any key: both jumps, each power, cancel and sound. Taking a key that is in use swaps the two. The keys are saved on that computer, and Reset keys brings the starting ones back. Phones show only the choice of side for the power buttons.
- A cancel button in each top corner drops the aim without jumping, so either hand can reach one.
- The ball can jump only while touching a surface. **(proposed)**

### Terrain sets the angle

| Terrain | What it asks for |
|---|---|
| Tall, sharp mountain shaped like an upside-down V | A steep angle |
| Wide gap | About 45 degrees |
| Building | A low, fast hit |
| Peak beyond base power | A power upgrade, or another route by a plateau or bounce |

### Stages

Each stage changes how the ball moves. The dashed path always includes the stage's effects. The code calls a stage a place.

Each stage has ten levels of its own, built for how the ball moves there: castles and dunes in the desert, tables of rock and drops in the canyon, islands in the clouds, long slides on ice, teeth of rock by the lava, craters and wide gaps on the moon. `src/levels/build.ts` has the pieces of land and `src/levels/stages.ts` puts them together. Grass hills keeps the first ten levels.

| Stage | Ball movement |
|---|---|
| Grass hills | Medium bounce. Grass slows a rolling ball steadily. Blades bend as the ball passes. |
| Windy canyon | Higher bounce on rock. A steady wind pushes the ball in the air. Its direction and strength are shown. |
| Ice peaks | Low friction. The ball slides far and holds only gentle slopes. |
| Sunny beach | Sand. The ball hardly bounces, stops soon and holds steep slopes. |
| Above the clouds | The highest bounce, and a slightly lighter pull. |
| Lava rocks | A lively bounce, with a light wind against the ball. |
| The moon | About two thirds of the normal pull, so jumps go much higher and farther. |

Each stage also has its own song, landing sounds, things floating in the air and dust thrown up by the ball.

### Start page

One big picture at a time. It scrolls with a finger, a mouse drag, the wheel, the arrows or the jump keys, and a flick passes several pictures. Four buttons along the bottom choose what to look at: Ball, Stage, Upgrades and Mode. The five powers stay along the top, because the power to start with can change before every run. Start is beside them, in the color of the chosen ball. The stage in the middle fills the background, even before it is bought. Starting while a locked picture is in the middle uses the last one owned.

### Story map

- Story opens a map: a path that winds up through the chosen stage, with a button for each level. The idea comes from the map in Candy Crush Saga; all the pictures are our own.
- The path is striped in the ball's color as far as the player has come, and dotted beyond.
- Banners split the story into three parts: First bounces, The long road and To the summit. Each shows its stars.
- The chosen ball waits at the farthest open level. When a new level opens, it hops along the path to it.
- Behind the path is a picture of the stage's land seen from above. The path has its own shape on each stage: easy bends on grass, hairpins in the canyon, jumps on the moon and so on.
- When the player's level is out of sight, a button leads back to it.
- Each level has three stars, one each for finishing it on Easy, Medium and Hard.
- One star on a level, from any difficulty, opens the next level. Stars are kept for each stage, and the first level of every stage is open.
- Stars are kept on the device. Levels in rooms with other players do not give stars.
- The map scrolls up and down on every screen.

### Buying balls and stages

| Ball | Coins | | Stage | Coins |
|---|---|---|---|---|
| Red rubber | Free | | Grass hills | Free |
| Watermelon | 2 | | Sunny beach | 3 |
| Beach ball | 3 | | Windy canyon | 4 |
| Tennis ball | 4 | | Above the clouds | 6 |
| Basketball | 5 | | Ice peaks | 8 |
| Football | 6 | | Lava rocks | 8 |
| Marble | 7 | | The moon | 9 |
| Eight ball | 8 | | | |
| Little planet | 8 | | | |
| Bowling ball | 9 | | | |
| Magma | 9 | | | |
| Disco ball | 9 | | | |
| Golden ball | 15 | | | |

A level holds 12 to 15 coins, so one good run buys almost anything. Balls differ only in looks. Buying a ball or a stage uses coins but does not lower a score, unlike an upgrade. What is bought is kept on the device under the player's username.

### Difficulty

| Mode | Path shown before a jump |
|---|---|
| Easy | Full dashed path, up to the first contact |
| Medium | First half of the path |
| Hard | None |

### Upgrades

Bought with coins in the Upgrades tab on the start page. Each has 3 steps, which cost 2, 3 and 4 coins. **(proposed)**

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

- Powers stack. The owner decided that the player picks one before the run and can hold several at once.
- More float in the level, usually off the easy route. Touching one adds it to the stack, and a second of the same kind is counted.
- Each held power has its own round button in a column on the left or right edge. The player chooses the side.
- Phones: tap the button. Computers: keys 1 to 5, or click. Double jump also works by tapping the side to jump toward while in the air.
- Different powers can be on at the same time, such as Powerball with Super bounce.
- Each power has its own look, `src/scenes/PowerFx.ts`: fire for Powerball, a glowing spring for Super bounce, streaks and copies of the ball for Super speed, rings of air for Double jump, and a trail of copies back along the arc for Rewind. The edges of the screen light up in the power's color. In a room everyone sees everyone's effects.
- On devices set to reduce motion, the screen does not shake or flash and there are fewer sparks.
- Using one costs no score. The second jump of a double jump does not count as a jump. **(proposed)**
- Upgrades are kept with the player's username, like coins. Unused powers are lost when the level ends. **(proposed)**
- The dashed path includes Powerball. **(proposed)**
- Every level can be finished without powerups. **(proposed)**

### Score

**Final score = value of coins left - jump penalty.** Spending coins on upgrades lowers the score.

- Starting values: a coin is worth 100 and a jump costs 25. Playtests will tune these. **(proposed)**
- The score cannot go below zero. **(proposed)**
- If time runs out before the star, the coins from that level are lost. This makes the star matter without changing the formula. **(proposed)**
- Ties go to fewer jumps, then to the faster time. **(proposed)**

### One session

The owner decided that a player plays one level at a time.

1. Title screen. After 45 seconds with nobody touching it, the game plays itself to attract people. Any key or touch returns to the title screen. These runs are not scored.
2. Choose a level on the map, then Easy, Medium or Hard. Finishing it wins that star, and the first star opens the next level.
3. Play the level, at most 60 seconds.
4. At the star, it jumps up, spins and flies into the ball. The score screen follows: coins, jumps, score, and the place on this device and online. The score saves by itself.
5. Choose Next level, Play again or Map. Nothing starts by itself.

Coins from finished levels go into a wallet. Coins spent on upgrades come off the next winning score. After 45 seconds without a touch, the game returns to the title and asks who is playing. Coins, upgrades, and bought balls and stages are kept on the device under each username, so they are back when the same name is entered, and every new name starts with nothing.

Levels are fixed and hand-made, so every player gets the same challenge. There are ten: 1 teaches the jump, 2 adds buildings, 3 has tall peaks, 4 is a staircase, 5 rolls over hills, 6 crosses four gaps, 7 is a town to knock down, 8 goes into a pit and out again, 9 is all downhill, and 10 climbs to the summit with a bit of everything.

### Usernames and leaderboards

- The game opens on a title screen: the logo over a canyon, a volcano and the moon at sunset, and boxes for the username and birthday, with the last name filled in. Play leads to the start page. The button under the coins changes the name. The name goes on both leaderboards and in rooms. In the logo, the ball flies along the dashed line over the words and breaks the last L, every 8 seconds. Devices set to reduce motion show the finished logo.
- After 45 seconds without a touch the name is asked again, with the last one filled in, so the next person at a booth can type their own.
- **This device:** the ten best runs for each level of each stage, on each difficulty, kept in the browser. It works without internet and is what the second screen shows.
- **Everyone:** the ten best players for each level of each stage, on each difficulty, kept in a Supabase database. Each player appears once, with their best run.
- Runs finished without internet wait on the device and go online later.
- **Signing in:** the owner decided on a name and a birthday, typed as four digits, day and month. A free name is signed up. A known name needs the same four digits and then works on any device, so its scores go to one player.
- A birthday is easy to guess, so this only keeps names apart. It must not protect anything of value. Five wrong tries close a name for 10 minutes, and later for up to an hour.
- The database keeps a bcrypt hash of the four digits. The device never stores them. It keeps a random secret, which the database accepts for later scores once the device has signed in.
- Names from before there were birthdays get theirs the next time their own device signs in.
- Without internet nobody can check the birthday. The game can still be played, and the name is checked when the first score goes out.
- Coins, upgrades, stars, and bought balls and stages stay on the device. They do not follow the name.
- The database tables are closed. The game can only call four functions, in `supabase/migrations`, which refuse scores no level allows. A person who studies the game could still send a made-up score within those limits.
- Scores from rooms are saved too, on the Easy boards, because rooms show the whole path.

### Beat the pro

- A pale ball, the ghost, replays the run to beat beside the player. Its name and score float above it.
- Each level and difficulty has its own. The first is the computer's run, called Pro, with 300 to 1125 points depending on the level. It uses no powers or upgrades. `tools/make_pro_runs.mjs` records these runs again after a level or the physics changes.
- A better run takes its place, by the same rules as the leaderboard, and carries that player's name. The next player races it.
- The result screen says how many points the player is ahead or behind.
- Staff clearing the boards also brings the computer's runs back.

### Release timing

- After a jump, the game says "Perfect jump", or how early or late the release was, such as "0.08 s early".
- Perfect means the flight collects a coin, a power or the star before its first landing. Otherwise the time is measured to the nearest release that would have.
- A jump with nothing within 0.3 seconds is not rated.
- The result screen sums up the run: how many jumps were perfect, how far off the misses were, and whether they lean early or late.
- The result screen also shows ball knowledge, the average closeness of the rated jumps as a percentage. From 80 it says "OK, you know ball", from 50 "You kind of know ball", and below that "You don't know ball".
- Timing does not change the score.

#### Combos

- A release that collects something is a perfect jump. Two or more in a row make a combo: the ball glows, a higher note plays each time, and the music gets louder and brighter.
- A jump that misses something in reach ends the combo. A jump with nothing in reach changes nothing.
- Combos never change the score. They exist only in solo runs, because the rating needs the run on the player's own device.

### Tutorial

- Ten short lessons on a practice land without a clock: aim, jump, cancel, perfect jumps and combos, keys, then one for each power. Each ends when the player has done the thing, and each can be skipped. Coins come back, so there is always one to aim at.
- The keys lesson shows three sets on a picture of a keyboard: number keys, everything around WASD, and arrows with letters for the powers. The same sets are in Settings, where every single key can also be changed. Phones skip this lesson.

### Player card

- After a win, a solo run or a race makes a card: name, ball, stage, score, a title for how it was played, and the path of the farthest jump.
- The QR code beside it opens the same card on a phone, where it can be saved as a picture. The big screen of a booth shows both after a run that reaches the board, and the next race waits 12 seconds for people to scan.
- The whole card is inside the link, after the `#`, which browsers do not send to a server. Nothing is stored. Anyone can write such a link, so a card proves nothing about the leaderboard.
- The card of a solo run shows its ball knowledge. A race has none, because the rating needs the run on the player's own device.

### Playing with others

The owner asked for this on December 28, 2026.

- The Mode button on the start page offers Story, All together and Take turns. Story is the game for one player described above.
- One player makes a room and shares its four-letter code or link. Up to six players join, each on their own device. That player picks the level and mode, and starts it.
- All balls share one level. They bump and bounce off each other, and a coin, a power or a building belongs to whoever gets there first.
- All together: anyone jumps at any time, for 60 seconds. Take turns: one jump each in order, at most ten jumps each and 12 seconds to choose one. **(proposed)**
- The score works the same way, and coins count only for players who reach the star. Upgrades are left out so that everyone starts equal. **(proposed)** Scores of players who reach the star go on the leaderboards, as described above.
- Emoji button: press it, drag to one of eight emojis and let go. It shows above that player's ball for everyone. A tap opens the choices too.
- If the player who made the room leaves, the next one takes over. Someone who joins during a level plays from the next one.
- A small game server runs the physics, so everyone sees the same result. It needs a computer or host that runs Node. Without internet, it works over the booth's own network.

### At a booth

- `/?booth` turns a computer into the big screen of a booth. The game plays itself until someone presses a key or touches the screen. That starts one 60-second run at once, with no menu, name or shop first.
- Everyone at the booth plays the same level with the whole path shown, so scores can be compared. It is Plains level 2 unless the address names another, such as `/?booth=canyon-3`.
- A run that makes the top ten asks for three letters, by keyboard or with the arrows on the screen. Then the screen gets ready for the next person. It also does that after 15 seconds without input during a run, and 14 seconds after a result, or 30 when it shows a player card.
- The result shows the run's ball knowledge, on the card or beside the score.
- Booth scores stay on that computer, so `/?board` on a second monitor shows them. They do not go online, because three letters are not a username.
- F switches full screen on and off, and M switches the sound.

#### Racing from the line

- The big screen shows a QR code. People in line scan it, type a name, pick any ball and get in line. Their phone tells them how many people are ahead of them and when they race.
- Races start by themselves: 20 seconds after the first person gets in line, 12 seconds once there are two, 6 once there are six. The big screen shows all balls and follows the first ones. Each race is on the next stage.
- Whoever has waited longest races next. Up to six race at once and up to 30 wait. Someone who never jumps loses their place, because they have probably left.
- Runs on the big screen and races take turns. No race starts during a run, and after a run the people in line go first.
- The line needs the game server, on the internet or on the booth's own network. If it cannot be reached, the code disappears, solo runs go on, and the screen keeps trying to connect.
- The QR code is made by `src/booth/qr.ts`, so no other service sees the link.

### Leaderboard (proposed)

- Saved on the booth machine. No internet is needed.
- A separate board for each level and difficulty.
- A second browser window shows the boards on another monitor, one level at a time, skips levels nobody has played, and jumps to a level when it gets a new score.
- Staff reset the boards by holding R for three seconds in the second window, then confirming.

## Goals

- A new player understands the game within about 5 seconds, without a tutorial.
- A session ends in under 3 minutes and resets cleanly.
- Every level can be finished with no upgrades.
- The game stays smooth over hours of repeated play.
- Judges can play it from a link.

## Not included

Accounts, public matchmaking, a level editor, random levels and story.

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

### Where the art and sound come from

- Grass hills background: made with the Z-Image-Turbo model (Apache 2.0 license), seed 11, with this prompt: "Hand-painted gouache background for a 2D side-scrolling game, wide panorama of rolling green hills, layered soft meadows, small distant trees and a winding path, bright blue sky with a few soft brushed clouds, warm morning light, visible paint texture, calm lower third with simple hills, no characters, no text, no buildings, no frame"
- All other backgrounds: painted by our own script, `tools/paint_places.py`.
- Balls: painted by our own code, `src/theme/ballArt.ts`. Object pictures: drawn by our own code, `src/theme/pictures.ts`.
- Land behind the story map: rendered by our own script, `tools/render_maps.py`, from generated terrain. No image model was used.
- Logo: made with Google Gemini from the owner's choice of three directions, then cut out by `tools/cut_logo.py` and split into moving parts by `tools/split_logo.py`, which also draws the unbroken L. A large copy is in `docs/logo.png`. Prompt of the last step: "Same words and same bent arc: YOU DON'T on top, KNOW BALL below. Heavier custom letters, tightly fitted, warm off-white with one crisp pale orange shade band along the bottom. Thick navy outline and a deep solid tomato-red block shadow. A bigger glossy red ball with one white stripe bounces off the corner of the last L, with three chipped chunks. A bold dashed white path with navy outline arcs over YOU DON'T and lands on the L. Flat graphic shapes, no glow."
- Title screen background: made with the Z-Image-Turbo model (Apache 2.0 license), seed 464907, 2048 by 1152, from a prompt for a vintage travel poster with flat bands of sunset sky, a cream moon, one navy volcano with a thin lava stream, snowy mountains, a red canyon and a dark hill in front.
- Browser icon: drawn by our own script, `tools/make_logo.py`.
- Lettering: Barlow Condensed (SIL Open Font License).
- All effects and the seven songs: made by our own script, `tools/make_sounds.py`, which models how real objects ring, bounce and break. No recordings or samples are used.
- Wind and rolling noise: made while the game runs, from the place and the ball's speed.
- Sounds that repeat often have several takes, and each play changes pitch and loudness a little.
- The speaker button or a key, M at first, turns sound off, and the choice is saved.

## Checks

- The previewed path matches the real flight up to first contact, for many angles and power levels.
- An automatic player finishes every level on every stage with the base ball.
- With several balls, the rooms, turns, bumps and dropped players have tests, and the path preview matches what the server does.
- Scoring, spending, time-out and reset rules have tests.
- A long automatic run of repeated sessions shows no slowdown and no leftover state. Done on December 30, 2026: 113 levels in a row in a browser and 315 races in a row in one room, with steady speed and memory.
- Broken messages and addresses, such as a stranger might send, do not stop the game server.
- The owner playtests each build, and a few new players try it without help.

## Build order

1. Ball, one hill, aim and dashed path. Done.
2. Start page. Done, then rebuilt around big pictures with balls and stages to buy.
3. Realistic ball movement for the three places. Done; still to be tuned by playing.
4. Level 1: buildings, coins, star and score. Done.
5. The five powerups. Done, and they stack.
6. Upgrades and the other levels. Done; prices and strengths still to be tuned by playing.
7. Session flow, leaderboards on the device and online, and second screen. Done.
8. Art, sound and idle play. Done; the owner still has to listen and judge the sound.
9. Playing with others. Built and tried with test players on one computer; real phones still to be tried.
10. Long-run test and hosting. Done. The video and the write-up are left.

## Left to the builder

Exact physics values, level layouts, colors, sounds and animation, all subject to the owner's review.
