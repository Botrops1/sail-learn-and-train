import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PREVIEW = 'https://botrops1.github.io/sail-learn-and-train/pr-preview';
const PULLS = 'repos/Botrops1/sail-learn-and-train/pulls';
const COMMENTS = 'repos/Botrops1/sail-learn-and-train/issues/7/comments';
let dir = '';

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'hooks-'));
  writeFileSync(join(dir, 'bad.md'), `Try ${PREVIEW}/pr-<N>/\nClaude-Session: x\n`);
  writeFileSync(join(dir, 'good.md'), `Try ${PREVIEW}/pr-7/\n`);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(hook: string, tool: string, input: object, event = 'PreToolUse') {
  const result = spawnSync('node', [`.claude/hooks/${hook}.mjs`], {
    input: JSON.stringify({
      hook_event_name: event,
      tool_name: tool,
      tool_input: input,
      cwd: dir,
    }),
    encoding: 'utf8',
  });
  return { status: result.status, out: result.stdout };
}
const bash = (hook: string, command: string) => run(hook, 'Bash', { command }).status;

describe('.claude/hooks', () => {
  it('block a text posted with gh, from the command or from a file', () => {
    for (const command of [
      `gh api ${PULLS}/7 -X PATCH -F body=@bad.md`,
      `gh api ${PULLS} -f title=T -f body="$(cat bad.md)"`,
      `gh api ${COMMENTS} -F body=@bad.md`,
      `jq -n --rawfile b bad.md '{body:$b}' | gh api ${PULLS}/7 -X PATCH --input -`,
      `gh pr edit 7 --body-file bad.md`,
    ]) {
      expect([command, bash('pr-body', command)]).toEqual([command, 2]);
      expect([command, bash('no-attribution', command)]).toEqual([command, 2]);
    }
    expect(bash('no-attribution', 'git commit -F bad.md')).toBe(2);
    expect(bash('no-attribution', 'git commit -m "Claude-Session: x"')).toBe(2);
  });

  it('let clean texts, reads and other commands pass', () => {
    for (const command of [
      `gh api ${PULLS}/7 -X PATCH -F body=@good.md`,
      `gh api ${PULLS}/7 --jq .body | grep "Claude-Session: pr-preview/pr-<N>"`,
      'cat bad.md',
      'echo "Claude-Session: pr-preview/pr-<N>"',
      'git commit -m "M1: a boat"',
    ]) {
      expect([command, bash('pr-body', command)]).toEqual([command, 0]);
      expect([command, bash('no-attribution', command)]).toEqual([command, 0]);
    }
  });

  it('still check the GitHub tools', () => {
    const body = `${PREVIEW}/pr-<N>/ Claude-Session: x`;
    expect(run('pr-body', 'mcp__github__update_pull_request', { body }).status).toBe(2);
    expect(run('no-attribution', 'mcp__github__add_issue_comment', { body }).status).toBe(2);
    expect(run('pr-body', 'mcp__github__get_file_contents', { path: body }).status).toBe(0);
  });

  it('remind of the full description only after a PR was created', () => {
    const after = (command: string) => run('pr-body', 'Bash', { command }, 'PostToolUse').out;
    expect(after(`gh api ${PULLS} -f title=T -f head=b -f base=main`)).toContain(
      'full description',
    );
    expect(after(`gh api ${PULLS}/7 -X PATCH -f title=T`)).toBe('');
    expect(after(`gh api "${PULLS}?state=open"`)).toBe('');
    expect(after('npm test')).toBe('');
  });
});
