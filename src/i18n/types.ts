export type UiLocale = "en" | "hi" | "bn";

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  disclaimer: string;
  aiOfflineTitle: string;
  aiOfflineBody: string;
  languageLabel: string;
  stats: {
    critical: string;
    high: string;
    medium: string;
    low: string;
    needsVerification: string;
    confirmed: string;
    rejected: string;
    duplicateClusters: string;
  };
  input: {
    singleTab: string;
    bulkTab: string;
    loadSampleSingle: string;
    loadSampleBulk: string;
    placeholderSingle: string;
    placeholderBulk: string;
    piiNote: string;
    submit: string;
    submitting: string;
    emptyError: string;
    maxBulkError: string;
  };
  voice: {
    title: string;
    start: string;
    stop: string;
    listening: string;
    unsupported: string;
    privacyNote: string;
  };
  queue: {
    title: string;
    empty: string;
    filters: {
      all: string;
      needsVerification: string;
      pending: string;
      confirmed: string;
      edited: string;
      rejected: string;
    };
    confirm: string;
    edit: string;
    reject: string;
    unmerge: string;
    save: string;
    cancel: string;
    pinOnMap: string;
    pinnedLabel: string;
    reasonLabel: string;
    locationLabel: string;
    peopleLabel: string;
    injuriesLabel: string;
    resourcesLabel: string;
    suggestedTitle: string;
    suggestionOnly: string;
    needsHumanVerification: string;
    simulatedBadge: string;
    reportsMerged: string;
  };
  simulate: {
    title: string;
    badge: string;
    subtitle: string;
    speed: string;
    start: string;
    resume: string;
    pause: string;
    reset: string;
  };
  map: {
    title: string;
    subtitle: string;
    selectingPrompt: string;
    cancelPin: string;
    pinnedCount: string;
    noPins: string;
  };
  trust: {
    title: string;
    subtitle: string;
    runFallback: string;
    runBoth: string;
    running: string;
    noResults: string;
  };
}
