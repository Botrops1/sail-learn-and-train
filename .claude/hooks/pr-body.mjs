// Hook (.claude/settings.json) for PR descriptions (owner, after PR 169: milestone PRs went out
// with `pr-<N>` links that do not open).
// - PreToolUse: blocks a PR description or GitHub comment that still carries a placeholder for the
//   PR number (scripts/pr-body.mjs says which forms). A new PR therefore opens with a one-line
//   body, and the full description is written once the number is known.
// - PostToolUse, after a PR was created: reminds the session, in its context, to write the full
//   description now with the real number and read it back.
// Only the text that gets published is checked (published.mjs).
import { readFileSync } from 'node:fs';
import { COMMENT_PLACEHOLDERS, PR_PLACEHOLDERS, placeholders } from '../../scripts/pr-body.mjs';
import { published } from './published.mjs';

const input = JSON.parse(readFileSync(0, 'utf8'));
const { kind, text } = published(input);

if (input.hook_event_name === 'PostToolUse') {
  if (kind === 'newPr') {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext:
            'If this opened a PR: next, before anything else, write its full description from the ' +
            "CLAUDE.md template, every preview link and the review line with this PR's real " +
            'number, every checklist item of docs/WORKFLOW.md as a full link; then read it back ' +
            'and check nothing is missing. The "PR description" CI check fails until it is ' +
            'complete.',
        },
      }),
    );
  }
  process.exit(0);
}

const patterns =
  kind === 'pr' || kind === 'newPr'
    ? PR_PLACEHOLDERS
    : kind === 'comment'
      ? COMMENT_PLACEHOLDERS
      : [];
const hits = placeholders(text, patterns);
if (hits.length > 0) {
  process.stderr.write(
    `Blocked: the text still has a placeholder for the PR number (${hits.join(', ')}). ` +
      'Put in the real number. For a new PR: open it with a one-line body ("Description ' +
      'follows."), then write the full description.\n',
  );
  process.exit(2);
}
