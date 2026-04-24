import { spawn } from 'node:child_process';

export type ClaudeModel = 'claude-opus-4-7' | 'claude-sonnet-4-6';

export type CallClaude = (args: {
  model: ClaudeModel;
  systemPrompt: string;
  userPrompt: string;
}) => Promise<string>;

export const callClaudeViaCLI: CallClaude = async ({ model, systemPrompt, userPrompt }) => {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--model',
        model,
        '--append-system-prompt',
        systemPrompt,
        '--tools',
        '',
        '--disable-slash-commands',
        '--exclude-dynamic-system-prompt-sections',
        '--no-session-persistence',
        '--output-format',
        'json',
        userPrompt,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c.toString()));
    child.stderr.on('data', (c) => (stderr += c.toString()));

    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`claude -p exited ${code}: ${stderr.trim() || stdout.trim()}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as { result?: string; response?: string };
        const text = parsed.result ?? parsed.response ?? stdout;
        resolve(text);
      } catch {
        resolve(stdout);
      }
    });
  });
};
