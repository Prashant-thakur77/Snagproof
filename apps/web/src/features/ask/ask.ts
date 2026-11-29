// "Ask your punch list": a plain-language question goes to the hybrid model with the project's items,
// and the answer plus the items it names come back. On-device when it can, the cloud when it can't.
import { runTask } from '../../ai/hybrid';
import { AskSchema, askPrompt, type AskResult } from '../../ai/prompts';
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL, type ItemOut } from '../../api/types';
import type { InferenceKind } from '../../components/InferencePill';

export interface AskRun {
  kind: InferenceKind;
  model: string;
  latencyMs: number;
  explain: string;
  error?: string;
  answer: string;
  matches: ItemOut[];
}

const line = (i: ItemOut) => `#${i.number} | ${i.title} | ${TRADE_LABEL[i.trade]} | ${i.room ?? 'no room'} | ${SEVERITY_LABEL[i.severity]} | ${STATUS_LABEL[i.status]}`;

/** Keep the items whose number the model named, in the project's own order. Pure. */
export function matchItems(numbers: number[], items: ItemOut[]): ItemOut[] {
  const want = new Set(numbers);
  return items.filter((i) => want.has(i.number));
}

export async function runAsk(projectId: string, question: string, items: ItemOut[]): Promise<AskRun> {
  const r = await runTask<AskResult>({
    task: 'T13',
    prompt: askPrompt({ question, items: items.slice(0, 80).map(line) }),
    schema: AskSchema,
    context: { projectId },
  });
  const kind: InferenceKind = r.inferenceSource === 'on_device' ? 'on_device' : r.inferenceSource === 'in_cloud' ? 'in_cloud' : r.inferenceSource === 'rules' ? 'rules' : r.inferenceSource === 'queued' ? 'queued' : 'skipped';
  return {
    kind,
    model: r.model,
    latencyMs: r.latencyMs,
    explain: r.decision.explain,
    error: r.error,
    answer: r.data?.answer ?? '',
    matches: r.data ? matchItems(r.data.item_numbers ?? [], items) : [],
  };
}
