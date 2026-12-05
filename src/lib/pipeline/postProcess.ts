import { TriageItem } from "@/lib/types";
import { dedupeIncidents, unmergeIncident } from "./deduper";
import { planIncident } from "./planner";
import { auditIncident } from "./auditor";
import { sortTriageQueue } from "./prioritizer";

/**
 * Run Deduper -> Planner -> Auditor -> Sort on a list of TriageItems,
 * preserving operator edits (`operatorEdited` / `status !== "pending"`).
 */
export function runPostExtractionPipeline(items: TriageItem[]): TriageItem[] {
  const deduped = dedupeIncidents(items);

  const enriched = deduped.map((item) => {
    const suggestedPlan = planIncident(item.extraction, item.priority);
    const audit = auditIncident({
      maskedMessage: item.maskedMessage,
      extraction: item.extraction,
      priority: item.priority,
      nulledFields: item.nulledFields,
      conflicts: item.conflicts,
    });

    return {
      ...item,
      suggestedPlan,
      audit,
    };
  });

  return sortTriageQueue(enriched);
}

/**
 * Unmerge a single merged incident in the queue and re-run Planner & Auditor
 * on the resulting individual items.
 */
export function unmergeInQueue(items: TriageItem[], targetId: string): TriageItem[] {
  const next: TriageItem[] = [];
  for (const item of items) {
    if (item.id === targetId && item.reports.length > 1) {
      const split = unmergeIncident(item).map((sub) => ({
        ...sub,
        suggestedPlan: planIncident(sub.extraction, sub.priority),
        audit: auditIncident({
          maskedMessage: sub.maskedMessage,
          extraction: sub.extraction,
          priority: sub.priority,
          nulledFields: sub.nulledFields,
          conflicts: sub.conflicts,
        }),
      }));
      next.push(...split);
    } else {
      next.push(item);
    }
  }
  return sortTriageQueue(next);
}
