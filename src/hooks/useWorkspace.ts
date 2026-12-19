import { useCallback, useMemo, useRef, useState } from 'react';
import { createAiClient, type AiTask } from '../services/aiClient';
import { connectionFor, type Connection } from '../services/connections';
import { answerPrompt, planPrompt, reflectionPrompt, reshapePrompt, storyPrompt, SYSTEM_PROMPT } from '../services/prompts';
import { answerSchema, planSchema, reflectionSchema, reshapeSchema, storySchema } from '../services/schemas';
import type { Admission, Answer, Entry, GardenFocus, Insight, LifeArea, PlanAction, Provenance, Story } from '../types';
import { fitEntries } from '../utils/contextBudget';
import { buildInsights, capAnswerConfidence, capConfidence, resolveEvidence } from '../utils/evidence';
import { buildDares, computeGardenState } from '../utils/gardenState';
import { hashText } from '../utils/hash';
import { countLabel, SAMPLE_NAMES, type SampleId } from '../utils/labels';
import { readFile } from '../utils/fileReader';
import { checkFile, isGibberish, parseContent } from '../utils/parser';
import { getPrivacyView, scrubStory, type PrivacyView } from '../utils/privacy';
import { createSearchIndex } from '../utils/semanticSearch';

export type TabId = 'year' | 'reflection' | 'ask' | 'plan' | 'story';
/** The Reflection step can be read as a garden or as a plain list. */
export type ReflectionView = 'garden' | 'list';
export type TaskName = 'reflection' | 'answer' | 'reshape' | 'plan' | 'story';

/** A generated result, plus a fingerprint of the inputs it was made from. */
interface Generated<T> {
  value: T;
  madeFrom: string;
  provenance: Provenance;
}
/** A message for the user. Problems are announced at once and shown at the top of the page. */
interface Notice {
  text: string;
  isProblem: boolean;
}
interface State {
  tab: TabId;
  entries: Entry[];
  /** The sample that was loaded, and how many entries it had. */
  sample: { id: SampleId; size: number } | null;
  reflection: Generated<{ insights: Insight[]; admissions: Admission[] }> | null;
  answers: Generated<Answer>[];
  plan: Generated<PlanAction[]> | null;
  story: Generated<Story> | null;
  challengeId: string | null;
  /** Keys of the dares the user has committed to. */
  committed: string[];
  /** IDs of insights the user said ring true. */
  confirmed: string[];
  gardenFocus: GardenFocus;
  /** The area whose mist the user is trying to clear in Ask & Reshape. */
  mistArea: LifeArea | null;
  reflectionView: ReflectionView;
  busy: TaskName[];
  notice: Notice | null;
  /** Where the most recent result came from, or null before the first one. */
  lastSource: Provenance['source'] | null;
  /** Goes up on every wipe, so half-typed text in the steps is dropped too. */
  wipes: number;
  /** Hosted Gemini by default, or a key held in memory until the page is refreshed. */
  connection: Connection;
}

const NOTHING_GENERATED = {
  reflection: null, answers: [], plan: null, story: null, challengeId: null, committed: [], confirmed: [], gardenFocus: null, mistArea: null,
};
const INITIAL: State = {
  tab: 'year', entries: [], sample: null, ...NOTHING_GENERATED, reflectionView: 'garden', busy: [], notice: null, lastSource: null, wipes: 0, connection: connectionFor(),
};
/** The demo engine and its prepared results are only downloaded once there is something to read. */
const loadDemo = () => import('../services/demoEngine');

const toggled = (list: string[], item: string) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);
const info = (text: string): Notice => ({ text, isProblem: false });
const problem = (text: string): Notice => ({ text, isProblem: true });
/** How long a sample waits for a live answer before its prepared reflection is shown, labelled as a demo. */
const SAMPLE_PREVIEW_MS = 1_500;
/** When a year is too big to send whole, this many related entries go first. */
const MAX_PRIORITY_ENTRIES = 60;

const ENTRIES_CHANGED = info('Your entries changed, so Jugnu stopped reading the old version. Open a step to read them again.');

/** Entries arrays are replaced, never edited, so each one needs reading only once. */
const entriesPrints = new WeakMap<Entry[], string>();
const entriesPrint = (entries: Entry[]): string => {
  const saved = entriesPrints.get(entries);
  if (saved !== undefined) return saved;
  const print = hashText(entries.map((entry) => entry.id + entry.text).join('|'));
  entriesPrints.set(entries, print);
  return print;
};
const insightsPrint = (insights: Insight[]) =>
  hashText(insights.map(({ id, title, finding, userNote }) => [id, title, finding, userNote].join('|')).join('||'));
const storyPrint = ({ shareableInsights, openEntries }: PrivacyView) => insightsPrint(shareableInsights) + entriesPrint(openEntries);

export function useWorkspace() {
  const [state, setState] = useState<State>(INITIAL);
  const [runAi] = useState(() => createAiClient());
  const latest = useRef(state);
  const inFlight = useRef(new Map<TaskName, { prompt: string; done: Promise<boolean>; cancel: AbortController }>());
  const session = useRef(0);
  /** The untouched demo reflection on screen while a sample waits for its live answer. */
  const preview = useRef<{ insights: Insight[]; admissions: Admission[] } | null>(null);
  const sampleRequest = useRef(0);

  const update = useCallback((patch: Partial<State>) => {
    latest.current = { ...latest.current, ...patch };
    setState(latest.current);
  }, []);

  const cancelAll = useCallback(() => {
    inFlight.current.forEach(({ cancel }) => cancel.abort());
    inFlight.current.clear();
  }, []);

  /** Saves changed entries and cancels any request still reading the old ones. Returns whether there was one. */
  const updateEntries = useCallback(
    (entries: Entry[]): boolean => {
      const { reflection } = latest.current;
      if (inFlight.current.size === 0) {
        update({ entries });
        return false;
      }
      cancelAll();
      const isWaiting = reflection?.provenance.reason === 'waiting';
      update({
        entries,
        busy: [],
        notice: ENTRIES_CHANGED,
        reflection: isWaiting ? { ...reflection, provenance: { ...reflection.provenance, reason: 'stopped' } } : reflection,
      });
      return true;
    },
    [cancelAll, update],
  );

  /**
   * Runs one AI task. A repeat of the same request joins the first, and a different one cancels it.
   * Resolves to false if the task was cancelled.
   */
  const perform = useCallback(
    <T>(name: TaskName, task: Omit<AiTask<T>, 'name' | 'system'>, apply: (data: T, provenance: Provenance) => void) => {
      const running = inFlight.current.get(name);
      if (running?.prompt === task.prompt) return running.done;
      running?.cancel.abort();
      const cancel = new AbortController();
      // Fetched now, so the fallback is already here if the connection drops.
      loadDemo().catch(() => undefined);
      update({ busy: [...latest.current.busy.filter((item) => item !== name), name], notice: null });
      const finish = (patch: Partial<State>) => {
        inFlight.current.delete(name);
        update({ busy: latest.current.busy.filter((item) => item !== name), ...patch });
      };
      const done = runAi({ ...task, name, system: SYSTEM_PROMPT }, latest.current.connection, cancel.signal)
        .then(({ data, ...provenance }) => {
          if (cancel.signal.aborted) return false;
          finish({ lastSource: provenance.source });
          apply(data, provenance);
          return true;
        })
        .catch(() => {
          // Nothing may fail silently or leave the page busy for ever.
          if (cancel.signal.aborted) return false;
          finish({ notice: problem('That step did not finish. Please try it again.') });
          return true;
        });
      inFlight.current.set(name, { prompt: task.prompt, done, cancel });
      return done;
    },
    [runAi, update],
  );

  const reflect = useCallback(() => {
    const { entries, connection } = latest.current;
    const readable = fitEntries(entries, connection.entryTokenBudget);
    return perform(
      'reflection',
      { prompt: reflectionPrompt(readable), schema: reflectionSchema, demo: async () => (await loadDemo()).demoReflection(entries) },
      (data, provenance) => {
        const { reflection: shown, answers, plan, story, challengeId, confirmed, busy } = latest.current;
        const wasPreview = shown?.provenance.reason === 'waiting';
        if (wasPreview) {
          const isTouched =
            shown.value !== preview.current || answers.length > 0 || confirmed.length > 0 || plan || story || challengeId || busy.length > 0;
          if (provenance.source === 'demo' || isTouched) {
            const reason = provenance.source === 'demo' ? provenance.reason : 'kept';
            update({ reflection: { ...shown, provenance: { ...shown.provenance, reason } } });
            return;
          }
        }
        const value = { insights: buildInsights(data.insights, entries), admissions: data.admissions };
        const skipped = provenance.source === 'live' && readable.length < entries.length;
        update({
          reflection: { value, madeFrom: entriesPrint(entries), provenance },
          challengeId: null,
          // These belonged to the insights that were just replaced.
          committed: [],
          confirmed: [],
          notice: skipped
            ? info(
                `${provenance.provider}’s free limit fits ${readable.length} of ${entries.length} entries at once. Jugnu read that many, spread across your year.`,
              )
            : wasPreview
              ? info(`${provenance.provider}’s live reading is in. It has replaced the demo result.`)
              : null,
        });
      },
    );
  }, [perform, update]);

  const buildPlan = useCallback(() => {
    const insights = latest.current.reflection?.value.insights ?? [];
    return perform(
      'plan',
      { prompt: planPrompt(insights), schema: planSchema, demo: async () => (await loadDemo()).demoPlan(insights) },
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
        prompt: storyPrompt(view.shareableInsights),
        schema: storySchema,
        demo: async () => (await loadDemo()).demoStory(view.shareableInsights, view.openEntries),
      },
      (data, provenance) =>
        update({ story: { value: scrubStory(data, view), madeFrom: storyPrint(view), provenance } }),
    );
  }, [perform, update]);

  const openTab = useCallback(
    async (tab: TabId) => {
      update({ tab, notice: null, challengeId: null, mistArea: null });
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
      cancelAll();
      update({ ...NOTHING_GENERATED, busy: [], notice: null, ...patch });
    },
    [cancelAll, update],
  );
  /** Loads a sample at once, says so, and opens its Reflection as soon as there is one to show. */
  const openSample = useCallback(
    async (id: SampleId) => {
      const request = (sampleRequest.current += 1);
      const askedIn = session.current;
      let entries: Entry[];
      try {
        entries = (await import('../data/samples')).loadSample(id);
      } catch {
        update({ notice: problem('The sample did not download. Check your connection and reload the page.') });
        return;
      }
      // A later click, or clearing the page, wins over a sample that was still on its way.
      if (request !== sampleRequest.current || askedIn !== session.current) return;
      resetWith({ entries, sample: { id, size: entries.length } });
      const startedIn = session.current;
      const { tab, connection } = latest.current;
      const showReflection = () => {
        if (session.current !== startedIn) return;
        if (latest.current.tab === 'year' && latest.current.reflection) update({ tab: 'reflection' });
      };
      const showPreview = async () => {
        const { demoReflection } = await loadDemo();
        const { reflection, tab: openNow } = latest.current;
        if (session.current !== startedIn || !inFlight.current.has('reflection')) return;
        if (reflection || openNow === 'plan' || openNow === 'story') return;
        const draft = demoReflection(entries);
        const value = { insights: buildInsights(draft.insights, entries), admissions: draft.admissions };
        const { provider } = connection;
        const provenance: Provenance = { source: 'demo', provider, model: null, cached: false, reason: 'waiting' };
        preview.current = value;
        update({ reflection: { value, madeFrom: entriesPrint(entries), provenance }, notice: null });
        showReflection();
      };
      const timer = setTimeout(() => void showPreview().catch(() => undefined), SAMPLE_PREVIEW_MS);

      const work = tab === 'year' ? reflect() : openTab(tab);
      const locked = entries.filter((entry) => entry.isPrivate).length;
      const loaded = `Loaded ${countLabel(entries.length, 'entry', 'entries')} from ${SAMPLE_NAMES[id]}.`;
      update({ notice: info(`${loaded} ${locked} locked in your Secret Jar.`) });
      const wasCancelled = (await work) === false;
      clearTimeout(timer);
      if (!wasCancelled) showReflection();
    },
    [openTab, reflect, resetWith, update],
  );
  /** Switches provider. Notes already here are read again by the new one. */
  const connect = useCallback(
    async (connection: Connection) => {
      resetWith({ connection, lastSource: null });
      const hasEntries = latest.current.entries.length > 0;
      const work = openTab(hasEntries ? 'reflection' : 'year');
      if (!hasEntries) update({ notice: info(`Using ${connection.provider} now. Open a sample or add your notes.`) });
      await work;
    },
    [openTab, resetWith, update],
  );
  const clearAll = useCallback(() => resetWith({ entries: [], sample: null }), [resetWith]);

  /** Returns everything held in memory to how the page first opened: key, notes, results, and saved answers. */
  const wipeAll = useCallback(() => {
    runAi.forget();
    preview.current = null;
    const wipes = latest.current.wipes + 1;
    resetWith({ ...INITIAL, wipes, notice: info('Key cleared and data wiped. This tab holds nothing of yours now.') });
  }, [resetWith, runAi]);

  const addText = useCallback(
    (text: string, source = 'Pasted notes'): boolean => {
      if (!text.trim()) {
        update({ notice: problem(`${source}: nothing to add yet. Paste a note, drop a file, or open a sample.`) });
        return false;
      }
      if (isGibberish(text)) {
        update({ notice: problem(`${source}: I can’t make sense of that text. Try a few plain notes with dates, or open a sample.`) });
        return false;
      }
      const { entries } = latest.current;
      const result = parseContent(text, source, entries);
      const stopped = result.entries.length > 0 && updateEntries([...entries, ...result.entries]);
      update({ notice: result.warning ? problem(result.warning) : stopped ? ENTRIES_CHANGED : null });
      return result.entries.length > 0;
    },
    [update, updateEntries],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const startedIn = session.current;
      const problems: string[] = [];
      let stopped = false;
      for (const file of files) {
        const unsupported = checkFile(file.name, file.size);
        if (unsupported) {
          problems.push(unsupported);
          continue;
        }
        update({ notice: info(`Reading ${file.name}…`) });
        const { entries: added, warning } = await readFile(file, latest.current.entries);
        if (session.current !== startedIn) return;
        if (warning) problems.push(warning);
        // Numbered again here, because notes may have been pasted while the file was being read.
        const { entries } = latest.current;
        const highest = entries.reduce((max, entry) => Math.max(max, Number(entry.id.slice(1))), 0);
        const numbered = added.map((entry, index) => ({ ...entry, id: `E${highest + index + 1}` }));
        if (numbered.length > 0 && updateEntries([...entries, ...numbered])) stopped = true;
      }
      update({ notice: problems.length > 0 ? problem(problems.join(' ')) : stopped ? ENTRIES_CHANGED : null });
    },
    [update, updateEntries],
  );

  const setEntriesPrivate = useCallback(
    (matches: (entry: Entry) => boolean, isPrivate: (entry: Entry) => boolean) =>
      updateEntries(latest.current.entries.map((entry) => (matches(entry) ? { ...entry, isPrivate: isPrivate(entry) } : entry))),
    [updateEntries],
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

  const toggleNoteShare = useCallback(
    (id: string) => replaceInsight(id, (insight) => ({ ...insight, isNoteShared: !insight.isNoteShared })),
    [replaceInsight],
  );

  const ask = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || isGibberish(question)) {
        update({ notice: problem(`${question ? 'I can’t read that question.' : 'Type a question first.'} Or use one of the starters.`) });
        return;
      }
      const { entries, connection } = latest.current;
      const related = createSearchIndex(entries).search(question, MAX_PRIORITY_ENTRIES);
      const readable = fitEntries(entries, connection.entryTokenBudget, related.map((hit) => hit.entry.id));
      await perform(
        'answer',
        { prompt: answerPrompt(question, readable), schema: answerSchema, demo: async () => (await loadDemo()).demoAnswer(question, entries) },
        (data, provenance) => {
          const points = data.points
            .map((point) => ({ ...point, evidence: resolveEvidence(point.evidence, entries) }))
            .filter((point) => point.evidence.length > 0);
          const confidence = capAnswerConfidence(data.confidence, points);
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
      const { entries, reflection, connection } = latest.current;
      const insight = reflection?.value.insights.find((item) => item.id === insightId);
      if (!insight || !note || isGibberish(note)) {
        update({ notice: problem('Tell Jugnu what is wrong or missing, in a sentence or two.') });
        return false;
      }
      const cited = insight.evidence.map((item) => item.entryId);
      const readable = fitEntries(entries, connection.entryTokenBudget, cited);
      const isDone = await perform(
        'reshape',
        { prompt: reshapePrompt(insight, note, readable), schema: reshapeSchema, demo: async () => (await loadDemo()).demoReshape(insight, note, entries) },
        (data) => {
          const found = resolveEvidence(data.evidence, entries);
          const evidence = found.length > 0 ? found : insight.evidence;
          const confidence = capConfidence(data.confidence, evidence);
          const { title, finding } = data;
          replaceInsight(insightId, (current) => ({ ...current, title, finding, evidence, confidence, userNote: note, isNoteShared: false }));
        },
      );
      if (!isDone) return false;
      if (latest.current.plan) void buildPlan();
      return true;
    },
    [buildPlan, perform, replaceInsight, update],
  );

  const challenge = useCallback(
    (challengeId: string) => {
      const insight = latest.current.reflection?.value.insights.find((item) => item.id === challengeId);
      // Coming back to the garden later shows the landmark this insight belongs to.
      update({ tab: 'ask', challengeId, gardenFocus: insight?.lifeArea ?? null, notice: null });
    },
    [update],
  );
  /** Opens Ask & Reshape on the area's least certain insight, if it has one. */
  const clearMist = useCallback(
    (area: LifeArea) => {
      const inArea = (latest.current.reflection?.value.insights ?? []).filter((insight) => insight.lifeArea === area);
      const insight = inArea.find((item) => item.confidence === 'thin') ?? inArea[0];
      update({ tab: 'ask', mistArea: area, challengeId: insight?.id ?? null, gardenFocus: area, notice: null });
    },
    [update],
  );
  const showInsight = useCallback(
    (insightId: string) => {
      update({ reflectionView: 'list' });
      void openTab('reflection');
      requestAnimationFrame(() => document.getElementById(`insight-${insightId}`)?.scrollIntoView());
    },
    [openTab, update],
  );
  const setReflectionView = useCallback((reflectionView: ReflectionView) => update({ reflectionView }), [update]);
  const focusGarden = useCallback((gardenFocus: GardenFocus) => update({ gardenFocus }), [update]);
  const toggleDare = useCallback((key: string) => update({ committed: toggled(latest.current.committed, key) }), [update]);
  const toggleConfirm = useCallback((id: string) => update({ confirmed: toggled(latest.current.confirmed, id) }), [update]);
  const clearNotice = useCallback(() => update({ notice: null }), [update]);
  const notify = useCallback((text: string, isProblem = false) => update({ notice: { text, isProblem } }), [update]);

  const insights = useMemo(() => state.reflection?.value.insights ?? [], [state.reflection]);
  const privacy = useMemo(() => getPrivacyView(state.entries, insights), [state.entries, insights]);
  const reflectionStale = useMemo(
    () => state.reflection !== null && state.reflection.madeFrom !== entriesPrint(state.entries),
    [state.entries, state.reflection],
  );
  // A plan made from older insights no longer fits them, so its dares leave the garden until it is rebuilt.
  const planIsCurrent = useMemo(
    () => state.plan !== null && state.plan.madeFrom === insightsPrint(insights),
    [state.plan, insights],
  );
  const dares = useMemo(
    () => (planIsCurrent ? buildDares(state.plan?.value ?? [], insights, state.committed) : []),
    [planIsCurrent, state.plan, insights, state.committed],
  );
  const garden = useMemo(
    () => (state.reflection ? computeGardenState({ entries: state.entries, insights, dares, confirmed: state.confirmed }) : null),
    [state.reflection, state.entries, insights, dares, state.confirmed],
  );
  const storyStale = useMemo(
    () => state.story !== null && state.story.madeFrom !== storyPrint(privacy),
    [state.story, privacy],
  );

  const actions = useMemo(
    () => ({
      openTab, openSample, clearAll, wipeAll, connect, addText, addFiles, toggleEntry, setAreaPrivate,
      toggleInsight, toggleNoteShare, reflect, ask, challenge, reshape, buildPlan, buildStory, clearNotice, notify,
      clearMist, showInsight, setReflectionView, focusGarden, toggleDare, toggleConfirm,
    }),
    [
      openTab, openSample, clearAll, wipeAll, connect, addText, addFiles, toggleEntry, setAreaPrivate,
      toggleInsight, toggleNoteShare, reflect, ask, challenge, reshape, buildPlan, buildStory, clearNotice, notify,
      clearMist, showInsight, setReflectionView, focusGarden, toggleDare, toggleConfirm,
    ],
  );

  return { ...state, insights, privacy, reflectionStale, storyStale, planIsCurrent, dares, garden, actions };
}

export type Workspace = ReturnType<typeof useWorkspace>;
