// What a tool call publishes on GitHub or in a commit, for the two hooks beside this file.
// Knows the GitHub tools (`mcp__github__…`), `git commit`, and `gh` (cloud sessions post with
// `gh api`). A Bash command is checked as a whole, together with the files it posts from; a file
// that an earlier program writes inside the same command cannot be seen.
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// Fields of the GitHub tools whose text is published (PR title and body, comments, commit messages).
const PUBLISHED_FIELDS = new Set(['title', 'body', 'message', 'commit_message', 'commit_title']);
const PR_TOOLS = new Set(['mcp__github__create_pull_request', 'mcp__github__update_pull_request']);
const COMMENT_TOOLS = new Set([
  'mcp__github__add_issue_comment',
  'mcp__github__add_reply_to_pull_request_comment',
  'mcp__github__add_comment_to_pending_review',
  'mcp__github__pull_request_review_write',
  'mcp__github__update_issue_comment',
]);
const MAX_FILE = 1_000_000;

const NAME = `["']?([^\\s"'|;&()<>]+)["']?`;
/** The ways a command names a file whose text it posts. */
const FILE_ARGUMENTS = [
  `--input[ =]${NAME}`,
  `--body-file[ =]${NAME}`,
  `--(?:raw)?file[ =]\\w+ ${NAME}`,
  `--file[ =]${NAME}`,
  `\\s-F ${NAME}`,
  `=@${NAME}`,
  `\\$\\((?:cat |<\\s*)${NAME}`,
];

function filesPosted(command, cwd) {
  const texts = [];
  for (const source of FILE_ARGUMENTS) {
    for (const [, name] of command.matchAll(new RegExp(source, 'g'))) {
      try {
        const file = path.resolve(cwd, name);
        const stat = statSync(file);
        if (stat.isFile() && stat.size <= MAX_FILE) texts.push(readFileSync(file, 'utf8'));
      } catch {
        // not a file (a field like `-F draft=true`), or not written yet
      }
    }
  }
  return texts;
}

/** The kind of GitHub write a `gh` command makes: `newPr`, `pr`, `comment`, `other`, or null. */
function ghWrite(command) {
  if (/\bgh\s+pr\s+create\b/.test(command)) return 'newPr';
  if (/\bgh\s+pr\s+edit\b/.test(command)) return 'pr';
  if (/\bgh\s+(?:pr|issue)\s+(?:comment|review)\b/.test(command)) return 'comment';
  if (/\bgh\s+(?:issue|release)\s+(?:create|edit)\b/.test(command)) return 'other';
  if (!/\bgh\s+api\b/.test(command)) return null;
  const method = /(?:-X|--method)[ =]?["']?([A-Z]+)/i.exec(command)?.[1]?.toUpperCase();
  const fields = /\s(?:-f|-F|--field|--raw-field|--input)\b/.test(command);
  if (method === 'GET' || (!method && !fields)) return null;
  if (/\/(?:comments|reviews|replies)\b/.test(command)) return 'comment';
  if (/\/pulls\/\d+["'\s]/.test(`${command} `)) return 'pr';
  if (/\/pulls["'\s]/.test(`${command} `)) return 'newPr';
  return 'other';
}

/** `{ kind, text }` of a hook's input; `kind` is null when the call publishes nothing. */
export function published(input) {
  const tool = input.tool_name ?? '';
  const args = input.tool_input ?? {};
  if (tool === 'Bash') {
    const command = String(args.command ?? '');
    const kind = ghWrite(command) ?? (/\bgit\b[^\n]*\bcommit\b/.test(command) ? 'commit' : null);
    if (kind === null) return { kind, text: '' };
    const files = filesPosted(command, input.cwd ?? process.cwd());
    return { kind, text: [command, ...files].join('\n') };
  }
  if (!tool.startsWith('mcp__github__')) return { kind: null, text: '' };
  const text = Object.entries(args)
    .filter(([key, value]) => PUBLISHED_FIELDS.has(key) && typeof value === 'string')
    .map(([, value]) => value)
    .join('\n');
  if (tool === 'mcp__github__create_pull_request') return { kind: 'newPr', text };
  if (PR_TOOLS.has(tool)) return { kind: 'pr', text };
  return { kind: COMMENT_TOOLS.has(tool) ? 'comment' : 'other', text };
}
