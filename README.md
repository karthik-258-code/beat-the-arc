# You Don't Know Ball

![The title screen: the logo over a land with a volcano, a canyon and the moon](docs/pictures/title.jpg)

Hold to swing the aim, let go to jump. Every jump has the same power, so the angle is everything. Smash through houses, pick up coins and reach the star before the minute is over.

**Play it: https://beat-the-arc.onrender.com**

The address still has the game's first name. The game sleeps when nobody plays, so the first visit can take about a minute to load. If you see an error page, wait a moment and reload.

It was made for the event mini game category of [Cloud9 x JetBrains: Sky's the Limit](https://cloud9.devpost.com/). One round takes at most a minute and needs one button.

![The level, with the dashed path of the next jump](docs/pictures/play.jpg)

## What it trains

Judging the arc of a throw matters in many shooters. After each jump the game says how early or late you let go, to a hundredth of a second. After each run it shows your ball knowledge, from 0 to 100%, and whether you know ball. A pale ball, the ghost, replays the run to beat beside you.

![The result, with ball knowledge](docs/pictures/result.jpg)

## Ways to play

| | |
|---|---|
| **Story** | Seven stages with ten levels each. Sand stops the ball, ice lets it slide, the canyon has wind and the moon has low gravity. |
| **Rooms** | Up to six players in one level, each on their own device. Balls bump into each other. Everyone jumps at once, or one after the other. |
| **Booth** | One tap starts one run. People in line scan a code and race on the big screen from their phones. |

![Five balls race on the big screen, with a code for the next people in line](docs/pictures/race.jpg)

## Controls

| | Computer | Phone |
|---|---|---|
| Aim and jump | Hold `A` or `D`, or the left or right arrow, then let go | Hold the left or right side, then let go |
| Use a power | `1` to `5`, or click its button | Tap its button |
| Cancel a jump | `Esc` | Tap a cross at the top |
| Sound | `M` | Speaker button |

![The end of a beach level, with the star just collected](docs/pictures/star.jpg)

Every key can be changed in Settings. The tutorial on the start page teaches all of it in ten short lessons.

## At an event

1. Open the game with `/?booth` at the end of the address on the big screen, and press `F` for full screen. To choose the level everyone plays, name it, such as `/?booth=canyon-3`.
2. For the leaderboard on a second monitor, open `/?board` in the same browser on the same computer.
3. To clear the day's scores, hold `R` for three seconds in the leaderboard window.

A run that makes the top ten gets a player card. The code beside it takes the card home on a phone.

![A player card](docs/pictures/card.jpg)

The screen gets itself ready for the next person. Solo runs and the leaderboard work without internet once the page is open. Races from phones need the game server, which can also run on the booth's own network.

## Run it yourself

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```
npm install
npm run dev
```

Then open the address it prints. Rooms work too. Other devices on the same network can join.

| Command | What it does |
|---|---|
| `npm test` | Runs all tests, including a computer player that has to finish all 70 levels |
| `npm run build` | Checks the types and builds the game and its server |
| `npm start` | Serves the built game with rooms, on port 8080 unless `PORT` is set |

In WebStorm, the same four are ready in the run menu at the top.

## How it is built

TypeScript, [Phaser](https://phaser.io/) for drawing, [Planck](https://piqnt.com/planck.js) for physics, Vite and Vitest. A small Node server runs the rooms, and Supabase keeps the online leaderboard.

| Folder | What is in it |
|---|---|
| `src/sim` | The rules and the physics. It knows nothing about screens, so the tests and the server use the same code as the game. |
| `src/scenes` | Draws a level and takes input |
| `src/levels` | The land, coins and buildings of all 70 levels |
| `src/server`, `src/party` | Rooms, and how devices talk to them |
| `src/booth` | The big screen and the phones in line |
| `src/menu`, `src/flow`, `src/card` | Start page, story map, results and player cards |
| `supabase/migrations` | The rules of the online leaderboard |
| `tools` | Scripts that made the pictures, the sound and the computer's runs |

The dashed path is not an estimate. It runs a copy of the real physics, so the ball lands where the line ends. A test compares the two.

The [design document](docs/superpowers/specs/2026-12-27-ball-game-design.md) has every rule, and the source of all art and sound.

## JetBrains tools and AI

WebStorm is the project's IDE. Its inspections check the code, and Junie, the JetBrains coding agent, built features such as ball knowledge. Claude Code wrote most of the rest. [How this game was made](docs/AI_WORKFLOW.md) says who did what.

## License

[MIT](LICENSE). The lettering is Barlow Condensed, under the SIL Open Font License.

This is a contest entry. Cloud9 and JetBrains do not endorse it.
