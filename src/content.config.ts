import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const fergusonId = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

const familyMemberStatus = z.enum(['alive', 'deceased', 'estranged']).nullable();

const sibling = z.object({
  name: z.string().min(1),
  relation: z.string().min(1),
  status: familyMemberStatus,
});

const chapterIdPattern = /^[1-7]\.[0-4]$/;

const baseFields = {
  chapter: z.string().regex(chapterIdPattern, 'must look like "1.0", "2.3", etc.'),
  part: z.number().int().min(1).max(7),
  summary: z.string().min(1),
};

const originChapter = z.object({
  chapter_type: z.literal('origin'),
  ...baseFields,
});

const fergusonChapter = z.object({
  chapter_type: z.literal('ferguson'),
  ...baseFields,
  ferguson: fergusonId.nullable(),
  status: z.enum(['alive', 'deceased', 'absent']),
  age: z.number().int().nullable(),
  year: z.number().int().nullable(),
  location: z.string().nullable(),
  family: z.object({
    father: familyMemberStatus,
    mother: familyMemberStatus,
    siblings_and_cousins: z.array(sibling),
  }),
  partner: z.string().nullable(),
  key_events: z.array(z.string()),
});

const chapters = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/chapters' }),
  schema: z.discriminatedUnion('chapter_type', [originChapter, fergusonChapter]),
});

export const collections = { chapters };
