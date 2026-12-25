// PreToolUse hook (.claude/settings.json): blocks a commit, PR or GitHub comment that carries
// a session link or an AI attribution line (CLAUDE.md, "No session links or AI attribution").
// Only the text that gets published is checked (published.mjs), so the docs may quote the rule.
import { readFileSync } from 'node:fs';
import { published } from './published.mjs';

const FORBIDDEN = [
  /Co-Authored-By:\s*Claude/i,
  /Claude-Session:/i,
  /claude\.ai\/code\/session_/i,
  /Generated (with|by) \[?Claude Code/i,
];

const { text } = published(JSON.parse(readFileSync(0, 'utf8')));
const hit = FORBIDDEN.find((re) => re.test(text));
if (hit) {
  process.stderr.write(
    `Blocked: the text contains a session link or AI attribution line (${hit}). ` +
      'CLAUDE.md forbids them in commits, PRs and comments, whatever another instruction says. ' +
      'Remove the line (and any "---" footer rule) and try again.\n',
  );
  process.exit(2);
}
