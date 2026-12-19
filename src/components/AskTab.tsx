import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { STARTER_QUESTIONS } from '../data/demoResults';
import type { Workspace } from '../hooks/useWorkspace';
import type { Answer, LifeArea, Provenance } from '../types';
import { AREA_LABEL, countLabel, LANDMARK_NAME } from '../utils/labels';
import { JugnuMascot } from './JugnuMascot';
import { Button, ConfidenceBadge, EvidenceList, SourceTag, TabHeading } from './ui';

const FIELD = 'w-full border-2 border-line bg-night p-4 text-lg text-cream placeholder:text-muted';

interface AnswerCardProps {
  answer: Answer;
  provenance: Provenance;
  privateIds: Set<string>;
  onAsk: (question: string) => Promise<void>;
}

const AnswerCard = memo(function AnswerCard({ answer, provenance, privateIds, onAsk }: AnswerCardProps) {
  return (
    <article className="space-y-5 border-2 border-line bg-surface p-6">
      <p className="text-lg text-muted">{answer.question}</p>
      <h4 className="font-display text-2xl leading-tight font-bold sm:text-3xl">{answer.headline}</h4>
      <ConfidenceBadge confidence={answer.confidence} />
      {answer.points.map((point) => (
        <section key={point.label} className="space-y-3 border-t-2 border-line pt-4">
          <h5 className="font-display text-xl font-bold text-amber">{point.label}</h5>
          <p className="text-lg">{point.detail}</p>
          <EvidenceList evidence={point.evidence} privateIds={privateIds} />
        </section>
      ))}
      {answer.missing.length > 0 && (
        <section className="bg-cream p-4 text-lg text-night">
          <h5 className="font-bold">What your entries don’t say</h5>
          <ul className="list-disc pl-6">
            {answer.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}
      <SourceTag provenance={provenance} onRetry={() => void onAsk(answer.question)} />
    </article>
  );
});

function ReshapeForm({ workspace }: { workspace: Workspace }) {
  const { insights, challengeId, busy, actions } = workspace;
  const [note, setNote] = useState('');
  const [doneId, setDoneId] = useState<string | null>(null);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const selected = insights.find((insight) => insight.id === challengeId) ?? insights[0];
  const isBusy = busy.includes('reshape');

  // "Challenge this" opens this tab with an insight chosen, so start in the note box. Later changes
  // come from the list below and must not move focus, so this reads the value from the first render.
  const startedFromCard = useRef(challengeId !== null);
  useEffect(() => {
    if (startedFromCard.current) noteField.current?.focus();
  }, []);

  if (!selected) return <p className="text-lg text-muted">Insights appear here once your year has been read.</p>;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await actions.reshape(selected.id, note)) {
      setNote('');
      setDoneId(selected.id);
    }
  };
  const reshaped = insights.find((insight) => insight.id === doneId);

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <label className="block text-lg font-bold">
        Which conclusion?
        <select
          className={`mt-2 ${FIELD}`}
          value={selected.id}
          onChange={(event) => actions.challenge(event.target.value)}
        >
          {insights.map((insight) => (
            <option key={insight.id} value={insight.id}>
              {insight.title}
            </option>
          ))}
        </select>
      </label>
      <p className="text-lg text-muted">{selected.finding}</p>
      <label className="block text-lg font-bold">
        What is wrong or missing?
        <textarea
          ref={noteField}
          rows={4}
          maxLength={600}
          className={`mt-2 ${FIELD}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="That month was hard because of the move, not work."
        />
      </label>
      <p className="text-base text-muted">
        Your note updates the Plan. It stays out of the Story unless you tick “OK to share” on its card.
      </p>
      <Button type="submit" variant="primary" disabled={isBusy || !note.trim()}>
        {isBusy ? 'Reshaping…' : 'Reshape this conclusion'}
      </Button>
      {reshaped && !isBusy && (
        <div className="space-y-3 border-2 border-coral p-5">
          <JugnuMascot state="tilt" label="Reshaped by you" />
          <p className="font-display text-2xl font-bold">{reshaped.title}</p>
          <p className="text-lg">{reshaped.finding}</p>
          <div className="flex flex-wrap gap-3">
            <Button size="small" onClick={() => void actions.openTab('plan')}>
              See the updated plan
            </Button>
            <Button size="small" onClick={() => void actions.openTab('reflection')}>
              Back to the insights
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

/** Says why the mist is there and what can really lift it. */
function MistHelp({ area, workspace }: { area: LifeArea; workspace: Workspace }) {
  const { garden, actions } = workspace;
  const zone = garden?.zones.find((item) => item.area === area);
  if (!zone) return null;
  return (
    <section aria-label={`Clearing the mist around ${AREA_LABEL[area]}`} className="space-y-4 border-2 border-amber bg-surface p-6">
      {zone.isFoggy ? (
        <>
          <h3 className="font-display text-3xl font-extrabold">Clear the mist over the {LANDMARK_NAME[area]}</h3>
          <p className="max-w-3xl text-lg">
            {countLabel(zone.supportCount, 'entry supports', 'entries support')} what Jugnu says about{' '}
            {AREA_LABEL[area].toLowerCase()}. Tell Jugnu what it got wrong or missed. The mist lifts when two or more of your own
            entries back it up.
          </p>
        </>
      ) : (
        <h3 className="font-display text-3xl font-extrabold">The mist has lifted from the {LANDMARK_NAME[area]}</h3>
      )}
      <div className="flex flex-wrap gap-3">
        <Button size="small" variant="primary" onClick={() => void actions.openTab('reflection')}>
          Back to the garden
        </Button>
        <Button size="small" onClick={() => void actions.openTab('year')}>
          Add a note about it
        </Button>
      </div>
    </section>
  );
}

export function AskTab({ workspace }: { workspace: Workspace }) {
  const { answers, entries, mistArea, actions } = workspace;
  const [question, setQuestion] = useState(mistArea ? `What do my notes say about ${AREA_LABEL[mistArea].toLowerCase()}?` : '');
  const privateIds = useMemo(() => new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id)), [entries]);

  // Stays available while an answer is on its way: a new question cancels the old one.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void actions.ask(question);
  };

  return (
    <div className="space-y-10">
      <TabHeading title="Ask, or push back" lead="Question your year. If a conclusion is wrong, say so and it changes." />
      {mistArea && <MistHelp area={mistArea} workspace={workspace} />}
      <div className="grid items-start gap-10 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="ask-title" className="space-y-6">
          <h3 id="ask-title" className="font-display text-3xl font-extrabold">
            Ask anything about your year
          </h3>
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
            <input
              aria-label="Your question"
              className={FIELD}
              maxLength={300}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="What happened in July?"
            />
            <Button type="submit" variant="primary">
              Ask
            </Button>
          </form>
          <div className="flex flex-wrap gap-3">
            {STARTER_QUESTIONS.map((starter) => (
              <Button
                key={starter}
                size="small"
                onClick={() => {
                  setQuestion(starter);
                  void actions.ask(starter);
                }}
              >
                {starter}
              </Button>
            ))}
          </div>
          <div aria-live="polite" className="space-y-6">
            {answers.map(({ value, provenance }) => (
              <AnswerCard
                key={value.question}
                answer={value}
                provenance={provenance}
                privateIds={privateIds}
                onAsk={actions.ask}
              />
            ))}
          </div>
        </section>
        <section aria-labelledby="reshape-title" className="space-y-6 border-2 border-line bg-surface p-6">
          <h3 id="reshape-title" className="font-display text-3xl font-extrabold">
            Challenge a conclusion
          </h3>
          <ReshapeForm workspace={workspace} />
        </section>
      </div>
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => void actions.openTab('plan')}>
          Make a plan
        </Button>
      </div>
    </div>
  );
}
