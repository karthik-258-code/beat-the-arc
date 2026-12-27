# How JetBrains tools were used

A running record for the hackathon write-up. It lists only what was really done.

WebStorm 2026.3.2 has a built-in MCP server. Claude Code wrote the code and used that server to check it with WebStorm.

## December 28, 2026

- Connected Claude Code to WebStorm through its MCP server. Running commands without confirmation (brave mode) stays off.
- Ran WebStorm's inspections (`lint_files`) on every TypeScript file after adding the ghost race and release timing. One warning is left, and it is deliberate: a canvas made as tall as it is wide.
- Ran the same inspections on the style sheets. They report color variables as unresolved because the code sets those while the game runs.
