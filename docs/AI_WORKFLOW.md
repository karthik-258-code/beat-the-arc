# How this game was made with AI and JetBrains tools

A running record. It lists only what was really done.

## Who did what

- **The owner** had the idea of the game and made the decisions: the ball and the fixed jump, holding to aim, the five powers, the stages, the difficulty levels, the story map, playing together, and what looked or felt wrong and had to change.
- **Claude Code** wrote most of the code, the tests and the documents, and tried out each part in a browser.
- **WebStorm** is the project's IDE. Claude Code connects to it through WebStorm's built-in MCP server and uses its inspections as a second check on code that an AI wrote.
- **Junie**, the JetBrains coding agent, builds small features from written tasks. Claude Code writes the task and reviews the result.
- **Pictures and sound:** the logo came from Google Gemini, and two backgrounds, the title screen and Grass hills, from the Z-Image-Turbo model. The owner chose the name and the logo. The rest is made by scripts in this project. The design document lists every source.

## How a change is made

1. The owner says what they want, in plain words.
2. Claude Code writes it, with tests for the rules and the physics.
3. The TypeScript compiler, the tests and the build run. The tests include a computer player that must finish every level on every stage.
4. WebStorm inspects the changed files. Each finding is fixed, or kept with a reason.
5. The owner plays it and says what to change.

## Open it in WebStorm

Open the folder, run `npm install`, and choose a button from the run menu at the top:

| Button | What it does |
|---|---|
| Play the game | Starts the game for development |
| All tests | Runs every test |
| Build | Checks the types and builds the game and its server |
| Run the built game with rooms | Serves the last build, with multiplayer |

## What Junie built

### December 30, 2026: arc accuracy, now called ball knowledge

- **Why:** the game trains judging the arc of a jump, so the result screen should put a number on it.
- **How:** Claude Code wrote the task, with the rule, five expected results and what not to touch. It sent the task to Junie's command line with the free Junie Lite model.
- **Junie changed four files:** the calculation in `src/sim/timing.ts`, the line on the result screen in `src/flow/Flow.ts`, a test with the five results in `tests/timing.test.ts`, and a sentence in the design document. It ran the type check and that test file itself.
- **Review by Claude Code:** the code was kept as Junie wrote it. All 430 tests and the build passed. The result screen was checked in a browser with made-up runs, after a win and after time ran out, at computer and phone sizes.
- **Worth knowing:** at the end Junie tried to stop a process left over from its own test run. It had already ended, so nothing happened.

### December 30, 2026: arc accuracy on cards and at the booth

- **Junie changed eight code and test files and the design document:** the number on the player card, in the card's link, and on the booth screen. It worked through WebStorm's own search, file and build tools.
- **The hard part:** a card is stored inside its QR code, which was full. The task said to shorten the address to make room, and to keep old links working. The task included a real old link as a test.
- **Review by Claude Code:** the result was right. The code that reads a link was made simpler, and a line that was there twice became one.
- **A mistake in the process:** Claude Code began tidying before Junie had finished, and Junie changed one name back. The review now waits until Junie has ended.

### December 31, 2026: ball knowledge

- **Why:** the game got the name You Don't Know Ball, so the number that shows how well you judge an arc took the same name.
- **Junie changed nine code and test files:** the new name everywhere, and a verdict beside the number, from "OK, you know ball" to "You don't know ball". It ran all tests.
- **Review by Claude Code:** the result was right. Two comments were made clearer and two extra variables were removed. Links to older cards still open.

## What the review found

### December 30, 2026

Claude Code read the main parts of the code again: rules, physics, rooms, server, booth, menus and drawing.

- **Fixed:** one made-up message, or one made-up address, could stop the game server and every room on it. `tests/server.test.ts` sends both. It failed before the fix and passes now.
- **Fixed:** at the end of a level, half the screen could be bare earth. The view now stops just past the last wall.

## What WebStorm found

### December 30, 2026

- Inspected the eight main files changed that day. The only finding is the `http://` link described below, which stays.

### December 29, 2026

- Inspected all 85 TypeScript files in `src`, a few at a time, because WebStorm timed out on 25 at once.
- **Fixed:** in `src/server/main.ts`, a missing file threw an error only so that the same function could catch it. It now answers "Not found" directly. An inspection afterwards found nothing.
- **Kept, with a reason:**
  - `src/server/Room.ts` compares a value with `true`, which WebStorm calls pointless. The value comes from the network, so it can be anything. A comment says so now.
  - `src/server/party.ts` has an `http://` link. Devices on a booth's own network connect that way.
  - `src/menu/Menu.ts` sets a height from a width, because that picture is square.
  - `src/flow/NameDialog.ts` has eight warnings about attributes that are correct for an SVG image.
- **A limit we found:** we put two mistakes in a temporary file. WebStorm's inspection reported the unused function but not the wrong type. The TypeScript compiler reported both. So both checks stay.
- Added the four run buttons above, and told WebStorm to leave the built files out of searches and inspections.

### December 28, 2026

- Connected Claude Code to WebStorm through its MCP server. Running commands without confirmation (brave mode) stays off.
- Ran WebStorm's inspections (`lint_files`) on every TypeScript file after adding the ghost race and release timing. One warning is left, and it is deliberate: a canvas made as tall as it is wide.
- Ran the same inspections on the style sheets. They report color variables as unresolved because the code sets those while the game runs.
- Ran the inspections on every script added or changed for playing with others. No errors. Four kinds of warnings were read and left as they are: an `http://` link, which is how devices on the booth's own network connect; the square canvas above; a not-found case that uses the same error path as a missing file; and a test that types HTML as a player name on purpose.
- Ran the inspections on the scripts changed for the story map, and later on the main scripts changed for the new stages, balls and power effects. No errors.
