/* core/constants.js — Version, state/algorithm/music-theory constants */

const VERSION = '1.34.2',
  BUILD = '2026-12-20';
const FIB = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144],
  ST = ['Active', 'Info', 'Archived'],
  STF = ['Active', 'Info', 'Archived'];
const ALGO0 = [
  {id: 'constant', name: 'Constant', formula: '[Frequency]', add: '[Frequency]', sub: '[Frequency]'},
  {
    id: 'algo1',
    name: 'Algorithm 1',
    formula: '2 * [Frequency] + 1',
    add: '[Frequency] + 1',
    sub: '[Frequency] - 1'
  },
  {
    id: 'algo2',
    name: 'Algorithm 2',
    formula: '3 * [Frequency] + 1',
    add: '[Frequency] + 1',
    sub: '[Frequency] - 1'
  },
  {
    id: 'fibonacci',
    name: 'Fibonacci',
    formula: '(Pow((1 + Sqrt(5))/2, [Frequency]) - Pow((1 - Sqrt(5))/2, [Frequency])) / Sqrt(5)',
    add: '[Frequency] + 1',
    sub: '[Frequency] - 2'
  },
  {
    id: 'quad',
    name: 'n^2 - n + 1',
    formula: 'Pow([Frequency], 2) - [Frequency] + 1',
    add: '[Frequency] + 1',
    sub: '[Frequency] - 1'
  }
];
const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
  SCALES = [
    'Natural Major',
    'Harmonic Minor',
    'Melodic Minor',
    'Diminished',
    'Harmonic Major',
    'Maj7 arp',
    'Min7 arp',
    'Dom7 arp',
    'Min7b5 arp',
    'Aug7 arp',
    'MinMaj7 arp',
    'Dim7 arp',
    'Min pentatonic',
    'Maj pentatonic'
  ],
  MODES = {
    'Natural Major': ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'],
    'Harmonic Minor': [
      'Harmonic Minor',
      'Locrian Natural 6',
      'Ionian Augmented',
      'Dorian #11',
      'Phrygian Dominant',
      'Lydian #9',
      'Ultralocrian'
    ],
    'Melodic Minor': [
      'Melodic minor',
      'Dorian b2(Phrygian #6)',
      'Lydian augmented',
      'Lydian dominant',
      'Mixolydian b6',
      'Aeolian b5(Locrian #2)',
      'Altered scale(super Locrian)'
    ],
    'Diminished': ['WholeHalf', 'HalfWhole'],
    'Harmonic Major': [
      'Harmonic Major',
      'Locrian ♮2 ♮6(Dorian b5)',
      'Altered Dominant ♮5(Phrygian b4)',
      'Melodic Minor #4(Lydian b3)',
      'Mixolydian b2',
      'Lydian Augmented #2',
      'Locrian bb7'
    ]
  };
const OPT = {
  roots: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  scales: [
    'Major',
    'Natural minor',
    'Harmonic minor',
    'Melodic minor',
    'Pentatonic minor',
    'Pentatonic major',
    'Blues',
    'Chromatic'
  ],
  modes: ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'],
  degrees: ['1', '2', '3', '4', '5', '6', '7'],
  strings: ['1', '2', '3', '4', '5', '6'],
  strokes: ['Down', 'Up', 'Alternate', 'Legato', 'Sweep', 'Hybrid', 'Palm mute']
};
const LBL = {
  roots: 'Roots',
  scales: 'Scales',
  modes: 'Modes',
  degrees: 'Degrees',
  strings: 'Strings',
  strokes: 'Strokes'
};
