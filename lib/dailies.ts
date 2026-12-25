// What a day in Dailys is made of. Shared by the page and the note importer, so the two can't drift apart.

export type Task = { id: string; text: string; completed: boolean };

export type Entry = {
  reflection: string;
  energy: string;
  observations: string;
  habits: Record<string, boolean>;
  tasks: Task[];
};

export type Meeting = {
  id: string;
  person: string;
  notes: string;
  granola_link: string;
  action_items: Task[];
};

// Energy faces, lowest to highest
export const FACES = ['😤', '😔', '😐', '😊', '🤩'];

export const HABITS = [
  { id: 'surf', label: 'Surf/Movement' },
  { id: 'write', label: 'Write in journal' },
  { id: 'meditate', label: 'Meditate 20+ mins' },
  { id: 'supplements', label: 'Supplements/Peptides' },
  { id: 'biofeedback', label: 'Biofeedback' },
] as const;

export type HabitId = (typeof HABITS)[number]['id'];
