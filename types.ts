export type Entry = {
  date: string; // ISO date string
  notes: string;
};

export type Project = {
  id: string;
  name: string;
  entries: Entry[];
  // How many days back the "recent" section shows (default 7)
  recentDays?: number;
};

export type Category = {
  id: string;
  name: string;
  projects: Project[];
};
