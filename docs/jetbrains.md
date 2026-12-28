# How JetBrains tools were used

A running record for the hackathon write-up. It lists only what was really done.

WebStorm 2026.3.2 has a built-in MCP server. Claude Code wrote the code and used that server to check it with WebStorm.

## December 28, 2026

- Connected Claude Code to WebStorm through its MCP server. Running commands without confirmation (brave mode) stays off.
- Ran WebStorm's inspections (`lint_files`) on every TypeScript file after adding the ghost race and release timing. One warning is left, and it is deliberate: a canvas made as tall as it is wide.
- Ran the same inspections on the style sheets. They report color variables as unresolved because the code sets those while the game runs.
- Ran the inspections on every script added or changed for playing with others. No errors. Four kinds of warnings were read and left as they are: an `http://` link, which is how devices on the booth's own network connect; the square canvas above; a not-found case that uses the same error path as a missing file; and a test that types HTML as a player name on purpose.
- Ran the inspections on the scripts changed for the story map, and later on the main scripts changed for the new stages, balls and power effects. No errors.
