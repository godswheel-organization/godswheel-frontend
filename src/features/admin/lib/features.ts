// Admin screens that are built but held back from this version. Turning one on shows its sidebar link and its page.
export const ADMIN_FEATURES = {
  // The activity log: who changed what. Planned for the next version (the API has no endpoint for it yet).
  history: false,
  // Reordering the category chips, and merging a speaker entered twice: the API has no endpoint for either yet.
  categoryOrder: false,
  speakerMerge: false,
} as const;
