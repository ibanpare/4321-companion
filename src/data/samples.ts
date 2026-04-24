// Throwaway hardcoded samples for Step 3. Prove routing + DESIGN.md layout
// without depending on the LLM pipeline. Deleted in Step 5 when real content
// from content/chapters/*.md replaces these.

export type OriginSample = {
  chapter_type: 'origin';
  chapter: string;
  part: number;
  summary: string;
};

export type FergusonSample = {
  chapter_type: 'ferguson';
  chapter: string;
  part: number;
  summary: string;
  ferguson: 1 | 2 | 3 | 4;
  status: 'alive' | 'deceased' | 'absent';
  age: number | null;
  year: number | null;
  location: string | null;
  family: {
    father: 'alive' | 'deceased' | 'estranged' | null;
    mother: 'alive' | 'deceased' | 'estranged' | null;
    siblings_and_cousins: Array<{
      name: string;
      relation: string;
      status: 'alive' | 'deceased' | 'estranged' | null;
    }>;
  };
  partner: string | null;
  key_events: string[];
};

export const origin: OriginSample = {
  chapter_type: 'origin',
  chapter: '1.0',
  part: 1,
  summary:
    'A Jewish immigrant named Isaac Reznikoff arrives at Ellis Island in 1900. An official, unable to parse the Russian, renames him Ichabod Ferguson. Ichabod moves to Newark, marries, and fathers Stanley, who grows up to marry Rose Adler. In the novel’s single line of shared time, Rose gives birth to Archibald Isaac Ferguson on March 3, 1947. From this one beginning the narrative splits into four.',
};

export const fergusons: FergusonSample[] = [
  {
    chapter_type: 'ferguson',
    chapter: '1.1',
    part: 1,
    summary:
      'Ferguson 1 grows up in Newark and moves to the suburb of Maplewood. Stanley’s appliance store, 3 Brothers Home World, is stable and prosperous. Family life is ordinary, the tempo slow; the center holds.',
    ferguson: 1,
    status: 'alive',
    age: 6,
    year: 1953,
    location: 'Maplewood, New Jersey',
    family: {
      father: 'alive',
      mother: 'alive',
      siblings_and_cousins: [
        { name: 'Francie', relation: 'cousin', status: 'alive' },
        { name: 'Jack', relation: 'uncle', status: 'alive' },
      ],
    },
    partner: null,
    key_events: [
      'Stanley’s appliance store prospers.',
      'Family settles into the Maplewood house.',
      'First clear memories of his parents’ world.',
    ],
  },
  {
    chapter_type: 'ferguson',
    chapter: '1.2',
    part: 1,
    summary:
      'Ferguson 2 grows up in Newark. Stanley’s brothers Arnold and Louis set the appliance store on fire in an insurance fraud; Stanley is ruined. The family never leaves the city. Rose carries the household through the ensuing grey years.',
    ferguson: 2,
    status: 'alive',
    age: 6,
    year: 1953,
    location: 'Newark, New Jersey',
    family: {
      father: 'alive',
      mother: 'alive',
      siblings_and_cousins: [
        { name: 'Francie', relation: 'cousin', status: 'alive' },
        { name: 'Arnold', relation: 'uncle', status: 'estranged' },
        { name: 'Louis', relation: 'uncle', status: 'estranged' },
      ],
    },
    partner: null,
    key_events: [
      'The arson at 3 Brothers Home World ruins Stanley.',
      'The family stays in Newark; the house in Maplewood never happens.',
      'Rose keeps the family intact through the collapse.',
    ],
  },
  {
    chapter_type: 'ferguson',
    chapter: '1.3',
    part: 1,
    summary:
      'Ferguson 3’s father Stanley dies in a freak fire at the appliance store. Rose is left a young widow with a small son. They move in with Rose’s parents; the shape of the family changes.',
    ferguson: 3,
    status: 'alive',
    age: 6,
    year: 1953,
    location: 'Newark, New Jersey',
    family: {
      father: 'deceased',
      mother: 'alive',
      siblings_and_cousins: [{ name: 'Francie', relation: 'cousin', status: 'alive' }],
    },
    partner: null,
    key_events: [
      'Stanley dies in the fire at the store.',
      'Rose and Ferguson move in with her parents.',
      'The absence of the father begins to shape everything that follows.',
    ],
  },
  {
    chapter_type: 'ferguson',
    chapter: '1.4',
    part: 1,
    summary:
      'Ferguson 4’s family is comfortable — Stanley’s store does well, and the parents’ marriage is tender. The boy grows up under a cooler, more reflective sky; attention turns early toward books.',
    ferguson: 4,
    status: 'alive',
    age: 6,
    year: 1953,
    location: 'West Orange, New Jersey',
    family: {
      father: 'alive',
      mother: 'alive',
      siblings_and_cousins: [{ name: 'Francie', relation: 'cousin', status: 'alive' }],
    },
    partner: null,
    key_events: [
      'Stanley’s store does quietly well.',
      'Rose and Stanley’s marriage is warm and steady.',
      'Ferguson becomes an early reader.',
    ],
  },
];

export function fergusonBySlug(slug: string): FergusonSample | undefined {
  const chapter = slug.replace('-', '.');
  return fergusons.find((f) => f.chapter === chapter);
}

export function fergusonsAtPart(part: number): FergusonSample[] {
  return fergusons.filter((f) => f.part === part);
}
