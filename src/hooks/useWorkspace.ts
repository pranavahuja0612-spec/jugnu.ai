import { useCallback, useMemo, useRef, useState } from 'react';
import { loadSample, type SampleId } from '../data/samples';
import type { AiTask } from '../services/aiClient';
import { demoAnswer, demoPlan, demoReflection, demoReshape, demoStory } from '../services/demoEngine';
import { runAi, selectConnection } from '../services/gemini';
import { answerPrompt, planPrompt, reflectionPrompt, reshapePrompt, storyPrompt, SYSTEM_PROMPT } from '../services/prompts';
import { answerSchema, planSchema, reflectionSchema, reshapeSchema, storySchema } from '../services/schemas';
import type { Admission, Answer, Entry, Insight, LifeArea, PlanAction, Provenance, Story } from '../types';
import { buildInsights, capConfidence, resolveEvidence } from '../utils/evidence';
import { hashText } from '../utils/hash';
import { checkFile, isGibberish, parseContent } from '../utils/parser';
import { getPrivacyView, scrubStory } from '../utils/privacy';

export type TabId = 'year' | 'reflection' | 'ask' | 'plan' | 'story';
export type TaskName = 'reflection' | 'answer' | 'reshape' | 'plan' | 'story';

/** A generated result, plus a fingerprint of the inputs it was made from. */
interface Generated<T> {
  value: T;
  madeFrom: string;
  provenance: Provenance;
}
interface State {
  tab: TabId;
  entries: Entry[];
  reflection: Generated<{ insights: Insight[]; admissions: Admission[] }> | null;
  answers: Generated<Answer>[];
  plan: Generated<PlanAction[]> | null;
  story: Generated<Story> | null;
  challengeId: string | null;
  busy: TaskName[];
  notice: string | null;
  sessionKey: string;
}

const NOTHING_GENERATED = { reflection: null, answers: [], plan: null, story: null, challengeId: null };
const INITIAL: State = { tab: 'year', entries: [], ...NOTHING_GENERATED, busy: [], notice: null, sessionKey: '' };

const entriesPrint = (entries: Entry[]) => hashText(entries.map((entry) => entry.id + entry.text).join('|'));
const insightsPrint = (insights: Insight[]) =>
  hashText(insights.map(({ id, title, finding, userNote }) => [id, title, finding, userNote].join('|')).join('||'));
const storyPrint = (entries: Entry[], insights: Insight[]) => {
  const { shareableInsights, openEntries } = getPrivacyView(entries, insights);
  return insightsPrint(shareableInsights) + entriesPrint(openEntries);
};

export function useWorkspace() {
  const [state, setState] = useState<State>(INITIAL);
  const latest = useRef(state);
  const inFlight = useRef(new Map<TaskName, Promise<void>>());
  const session = useRef(0);

  const update = useCallback((patch: Partial<State>) => {
    latest.current = { ...latest.current, ...patch };
    setState(latest.current);
  }, []);

  /** Runs one AI task. A repeat call joins the first, and results for replaced data are dropped. */
  const perform = useCallback(
    <T>(name: TaskName, task: Omit<AiTask<T>, 'name' | 'system'>, apply: (data: T, provenance: Provenance) => void) => {
      const running = inFlight.current.get(name);
      if (running) return running;
      const startedIn = session.current;
      update({ busy: [...latest.current.busy, name], notice: null });
      const connection = selectConnection(latest.current.sessionKey);
      const promise = runAi({ ...task, name, system: SYSTEM_PROMPT }, connection).then(({ data, ...provenance }) => {
        if (session.current !== startedIn) return;
        inFlight.current.delete(name);
        update({ busy: latest.current.busy.filter((item) => item !== name) });
        apply(data, provenance);
      });
      inFlight.current.set(name, promise);
      return promise;
    },
    [update],
  );

  const reflect = useCallback(() => {
    const { entries } = latest.current;
    return perform(
      'reflection',
      { prompt: reflectionPrompt(entries), schema: reflectionSchema, demo: () => demoReflection(entries) },
      (data, provenance) => {
        const value = { insights: buildInsights(data.insights, entries), admissions: data.admissions };
        update({ reflection: { value, madeFrom: entriesPrint(entries), provenance }, challengeId: null });
      },
    );
  }, [perform, update]);

  const buildPlan = useCallback(() => {
    const insights = latest.current.reflection?.value.insights ?? [];
    return perform(
      'plan',
      { prompt: planPrompt(insights), schema: planSchema, demo: () => demoPlan(insights) },
      (data, provenance) => {
        const known = new Set(insights.map((insight) => insight.id));
        const value = data.actions.filter((action) => known.has(action.insightId));
        update({ plan: { value, madeFrom: insightsPrint(insights), provenance } });
      },
    );
  }, [perform, update]);

  const buildStory = useCallback(async () => {
    const { entries, reflection } = latest.current;
    const insights = reflection?.value.insights ?? [];
    const view = getPrivacyView(entries, insights);
    if (view.shareableInsights.length === 0) return;
    await perform(
      'story',
      {
        prompt: storyPrompt(view.shareableInsights, view.openEntries.length),
        schema: storySchema,
        demo: () => demoStory(view.shareableInsights, view.openEntries),
      },
      (data, provenance) =>
        update({ story: { value: scrubStory(data, view), madeFrom: storyPrint(entries, insights), provenance } }),
    );
  }, [perform, update]);

  const openTab = useCallback(
    async (tab: TabId) => {
      update({ tab, notice: null });
      if (tab === 'year' || latest.current.entries.length === 0) return;
      if (!latest.current.reflection) await reflect();
      const { reflection, plan, story } = latest.current;
      if (!reflection) return;
      if (tab === 'plan' && plan?.madeFrom !== insightsPrint(reflection.value.insights)) await buildPlan();
      if (tab === 'story' && !story) await buildStory();
    },
    [buildPlan, buildStory, reflect, update],
  );

  const resetWith = useCallback(
    (patch: Partial<State>) => {
      session.current += 1;
      inFlight.current.clear();
      update({ ...NOTHING_GENERATED, busy: [], notice: null, ...patch });
    },
    [update],
  );
  const openSample = useCallback((id: SampleId) => resetWith({ entries: loadSample(id) }), [resetWith]);
  const clearAll = useCallback(() => resetWith({ entries: [] }), [resetWith]);
  const connect = useCallback((sessionKey: string) => resetWith({ sessionKey, tab: 'year' }), [resetWith]);

  const addText = useCallback(
    (text: string, source = 'Pasted notes'): boolean => {
      if (!text.trim()) {
        update({ notice: `${source}: nothing to add yet. Paste a note, drop a file, or open a sample.` });
        return false;
      }
      if (isGibberish(text)) {
        update({ notice: `${source}: I can’t make sense of that text. Try a few plain notes with dates, or open a sample.` });
        return false;
      }
      const { entries } = latest.current;
      const result = parseContent(text, source, entries);
      update({ entries: [...entries, ...result.entries], notice: result.warning });
      return result.entries.length > 0;
    },
    [update],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const problems: string[] = [];
      for (const file of files) {
        let problem = checkFile(file.name, file.size);
        if (!problem) {
          try {
            addText(await file.text(), file.name);
            problem = latest.current.notice;
          } catch {
            problem = `${file.name}: this file could not be opened. Try saving it again.`;
          }
        }
        if (problem) problems.push(problem);
      }
      update({ notice: problems.join(' ') || null });
    },
    [addText, update],
  );

  const setEntriesPrivate = useCallback(
    (matches: (entry: Entry) => boolean, isPrivate: (entry: Entry) => boolean) =>
      update({
        entries: latest.current.entries.map((entry) => (matches(entry) ? { ...entry, isPrivate: isPrivate(entry) } : entry)),
      }),
    [update],
  );
  const toggleEntry = useCallback(
    (id: string) => setEntriesPrivate((entry) => entry.id === id, (entry) => !entry.isPrivate),
    [setEntriesPrivate],
  );
  const setAreaPrivate = useCallback(
    (area: LifeArea, isPrivate: boolean) => setEntriesPrivate((entry) => entry.lifeArea === area, () => isPrivate),
    [setEntriesPrivate],
  );

  const replaceInsight = useCallback(
    (id: string, change: (insight: Insight) => Insight) => {
      const { reflection } = latest.current;
      if (!reflection) return;
      const insights = reflection.value.insights.map((insight) => (insight.id === id ? change(insight) : insight));
      update({ reflection: { ...reflection, value: { ...reflection.value, insights } } });
    },
    [update],
  );
  const toggleInsight = useCallback(
    (id: string) => replaceInsight(id, (insight) => ({ ...insight, isPrivate: !insight.isPrivate })),
    [replaceInsight],
  );

  const ask = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || isGibberish(question)) {
        update({ notice: `${question ? 'I can’t read that question.' : 'Type a question first.'} Or use one of the starters.` });
        return;
      }
      const { entries } = latest.current;
      await perform(
        'answer',
        { prompt: answerPrompt(question, entries), schema: answerSchema, demo: () => demoAnswer(question, entries) },
        (data, provenance) => {
          const points = data.points
            .map((point) => ({ ...point, evidence: resolveEvidence(point.evidence, entries) }))
            .filter((point) => point.evidence.length > 0);
          const confidence = capConfidence(data.confidence, points.flatMap((point) => point.evidence));
          const value: Answer = { ...data, question, points, confidence };
          const older = latest.current.answers.filter((item) => item.value.question !== question);
          update({ answers: [{ value, madeFrom: entriesPrint(entries), provenance }, ...older] });
        },
      );
    },
    [perform, update],
  );

  const reshape = useCallback(
    async (insightId: string, rawNote: string): Promise<boolean> => {
      const note = rawNote.trim();
      const { entries, reflection } = latest.current;
      const insight = reflection?.value.insights.find((item) => item.id === insightId);
      if (!insight || !note || isGibberish(note)) {
        update({ notice: 'Tell Jugnu what is wrong or missing, in a sentence or two.' });
        return false;
      }
      await perform(
        'reshape',
        { prompt: reshapePrompt(insight, note, entries), schema: reshapeSchema, demo: () => demoReshape(insight, note) },
        (data) => {
          const found = resolveEvidence(data.evidence, entries);
          const evidence = found.length > 0 ? found : insight.evidence;
          const confidence = capConfidence(data.confidence, evidence);
          const { title, finding } = data;
          replaceInsight(insightId, (current) => ({ ...current, title, finding, evidence, confidence, userNote: note }));
        },
      );
      if (latest.current.plan) void buildPlan();
      return true;
    },
    [buildPlan, perform, replaceInsight, update],
  );

  const challenge = useCallback((challengeId: string) => update({ tab: 'ask', challengeId, notice: null }), [update]);
  const setNotice = useCallback((notice: string | null) => update({ notice }), [update]);

  const insights = useMemo(() => state.reflection?.value.insights ?? [], [state.reflection]);
  const privacy = useMemo(() => getPrivacyView(state.entries, insights), [state.entries, insights]);
  const reflectionStale = useMemo(
    () => state.reflection !== null && state.reflection.madeFrom !== entriesPrint(state.entries),
    [state.entries, state.reflection],
  );
  const storyStale = useMemo(
    () => state.story !== null && state.story.madeFrom !== storyPrint(state.entries, insights),
    [state.entries, state.story, insights],
  );

  const actions = useMemo(
    () => ({
      openTab, openSample, clearAll, connect, addText, addFiles, toggleEntry, setAreaPrivate,
      toggleInsight, reflect, ask, challenge, reshape, buildPlan, buildStory, setNotice,
    }),
    [
      openTab, openSample, clearAll, connect, addText, addFiles, toggleEntry, setAreaPrivate,
      toggleInsight, reflect, ask, challenge, reshape, buildPlan, buildStory, setNotice,
    ],
  );

  return { ...state, insights, privacy, reflectionStale, storyStale, isLive: selectConnection(state.sessionKey) !== null, actions };
}

export type Workspace = ReturnType<typeof useWorkspace>;
