import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type ReviewerFailure = {
  reviewer: string;
  reason: string;
};

export type EscalationInput = {
  chapterId: string;
  draft: string;
  iterations: Array<{
    iteration: number;
    draft: string;
    failures: ReviewerFailure[];
  }>;
  outputDir?: string;
};

export function writeEscalation(input: EscalationInput): string {
  const dir = input.outputDir ?? 'content/chapters/_escalations';
  mkdirSync(dir, { recursive: true });
  const fileName = `${input.chapterId.replace('.', '-')}.md`;
  const path = join(dir, fileName);

  const now = new Date().toISOString();
  const lines: string[] = [];
  lines.push(`# Escalation — chapter ${input.chapterId}`);
  lines.push('');
  lines.push(`Escalated at: ${now}`);
  lines.push(`Iterations run: ${input.iterations.length}`);
  lines.push('');
  lines.push('## Final draft');
  lines.push('');
  lines.push('```');
  lines.push(input.draft);
  lines.push('```');
  lines.push('');
  for (const iter of input.iterations) {
    lines.push(`## Iteration ${iter.iteration} — reviewer failures`);
    lines.push('');
    for (const failure of iter.failures) {
      lines.push(`- **${failure.reviewer}**: ${failure.reason}`);
    }
    lines.push('');
  }
  lines.push('## Next steps');
  lines.push('');
  lines.push('Hand-fix the draft, or adjust prompts and rerun `bun run scripts/pipeline/generate-notes.ts ' + input.chapterId + '`.');
  lines.push('');

  writeFileSync(path, lines.join('\n'));
  return path;
}
