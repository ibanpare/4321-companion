import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { chapterSchema } from './schemas/chapter';

const chapters = defineCollection({
  // Non-recursive so the loader skips _escalations/ and any future _scratch dirs.
  loader: glob({ pattern: '*.md', base: './content/chapters' }),
  schema: chapterSchema,
});

export const collections = { chapters };
