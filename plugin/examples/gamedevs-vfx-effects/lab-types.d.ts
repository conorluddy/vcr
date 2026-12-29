// What check.ts calls inside lab.html; lab.js itself is plain JavaScript.
export declare const lab: {
  lab: {
    threeRevision: string;
    examine(stage: unknown, id: string): { id: string; ms: number };
    replaysItsSeed(stage: unknown, id: string): boolean;
    outOfRange(stage: unknown, id: string): [number, number];
  };
  stage: unknown;
};
