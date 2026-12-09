#!/usr/bin/env node
// PreToolUse hook (Bash): block commands that CLAUDE.md forbids or that are
// hard to undo. Exit code 2 blocks the call and shows the message to Claude.
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = (JSON.parse(raw).tool_input || {}).command || "";
  } catch {
    process.exit(0);
  }
  const rules = [
    [/git\s+push\b[^\n]*(--force\b|--force-with-lease\b|\s-f\b)/, "force-push is forbidden (CLAUDE.md)"],
    [/git\s+reset\s+--hard/, "git reset --hard discards work; ask the user first"],
    [/git\s+clean\s+-[a-z]*f/, "git clean -f deletes untracked files; ask the user first"],
    [/(cat|type|Get-Content|less|more)\s+[^\n|;]*\.env\b/i, "do not read .env files (secrets)"],
    [/\bcurl\b[^\n]*\|\s*(sh|bash|pwsh|powershell)/i, "piping a download into a shell is blocked"],
  ];
  for (const [re, why] of rules) {
    if (re.test(cmd)) {
      console.error(`Blocked by .claude/hooks/block-dangerous.js: ${why}`);
      process.exit(2);
    }
  }
  process.exit(0);
});
