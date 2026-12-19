# DevBoard VS Code Extension

Work directly with your DevBoard tasks from VS Code:

- **Status Bar Ticker**: Shows your active `#DB-xxxx` In Progress card.
- **`DevBoard: Pause & Save Context Snapshot`**: Saves your current Git branch, open file/line, and next-step note directly to DevBoard so you can pick up tomorrow in 1 click.
- **`DevBoard: Send Selection as Task / Bug Card`**: Highlight any broken function or error inside VS Code and turn it into a syntax-highlighted DevBoard card.

## Local Development / Install
1. Open `devboard/vscode-extension` in VS Code and press `F5` (Extension Development Host), OR package with `npx @vscode/vsce package` to install the `.vsix`.
2. Run Command Palette → `DevBoard: Configure URL & API Token` (or run `node cli/index.js init` in your workspace root so `.devboardrc.json` is auto-detected).
