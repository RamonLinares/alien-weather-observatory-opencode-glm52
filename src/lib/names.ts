import { mulberry32, randPick } from './prng';

const ROOTS = [
  'Aoi', 'Velu', 'Sera', 'Nemi', 'Hali', 'Lir', 'Toru', 'Yune',
  'Kael', 'Pher', 'Zeph', 'Mira', 'Solen', 'Iris', 'Cael', 'Noct',
  'Vela', 'Ori', 'Thera', 'Suun', 'Ryn', 'Elio', 'Maren', 'Ather'
];

const SUF1 = ['a', 'is', 'en', 'or', 'une', 'yx', 'ai', 'oth', 'il', 'ar', 'e', 'uun'];
const SUF2 = ['ra', 'ne', 'va', 'da', 'ma', 'tha', 'lya', 'ssa', 'wyn', 'tia'];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Deterministic, anime-adjacent sci-fi name from a seed. */
export function planetName(seed: number): { name: string; designation: string } {
  const rng = mulberry32(seed ^ 0x51ed3b1a);
  const root = randPick(rng, ROOTS);
  const s1 = randPick(rng, SUF1);
  const s2 = randPick(rng, SUF2);
  const useDouble = rng() < 0.45;
  const name = useDouble ? `${root}${s1}-${s2}` : `${root}${s1}`;
  const designation = ROMAN[Math.floor(rng() * ROMAN.length) % ROMAN.length];
  return { name, designation };
}
