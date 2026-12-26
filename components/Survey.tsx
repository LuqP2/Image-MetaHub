import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { usePromptDialogFocus } from '../hooks/usePromptDialogFocus';
import { useTranslation, type MessageKey, type Translate } from '../i18n/useTranslation';
import {
  codePointCount, SURVEY_COMMENT_LIMIT, SURVEY_DETAIL_LIMIT, surveyOptions, surveyQuestions,
  type SurveyAnswers, type SurveyAudience, type SurveyDetails, type SurveyDraft,
  type SurveyQuestion, type SurveyResult, type SurveyTechnicalInfo,
} from '../utils/surveyContract.mjs';
import './Survey.css';

const title = (t: Translate, id: SurveyQuestion) => t(`survey.question.${id}` as MessageKey);
const option = (t: Translate, id: SurveyQuestion, value: string) => t(`survey.option.${id}.${value}` as MessageKey);

function Choices({ id, selected, pending, onChoose }: {
  id: SurveyQuestion;
  selected?: string | null;
  pending?: boolean;
  onChoose: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="survey-choices">
      {surveyOptions[id].map(value => (
        <button key={value} type="button" className="ui-btn survey-choice"
          aria-pressed={selected === value} aria-disabled={pending || undefined} onClick={() => onChoose(value)}>
          {option(t, id, value)}
        </button>
      ))}
    </div>
  );
}

export function SurveyInvite({ audience, onChoose, onVisible, onDismiss, onAnsweredByEmail }: {
  audience: SurveyAudience;
  onChoose: (value: string) => void;
  onVisible: () => void;
  onDismiss: () => void;
  onAnsweredByEmail: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        onVisible();
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <section ref={ref} className="ui-card survey-invite mb-2 shrink-0 space-y-2 p-2.5" aria-labelledby="survey-invite-title">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div>
          <h2 id="survey-invite-title" className="text-sm font-semibold">{title(t, 'improvement')}</h2>
          <p className="text-xs opacity-75">{t('survey.inviteHint')}</p>
        </div>
        <div className="flex flex-wrap gap-1 text-xs">
          {audience === 'pro' && <button type="button" className="ui-btn-ghost" onClick={onAnsweredByEmail}>{t('survey.answeredByEmail')}</button>}
          <button type="button" className="ui-btn-ghost" onClick={onDismiss}>{t('survey.dismiss')}</button>
        </div>
      </div>
      <button type="button" className="ui-btn survey-invite-toggle" aria-expanded={expanded}
        aria-controls="survey-invite-options" onClick={() => setExpanded(value => !value)}>
        {t(expanded ? 'survey.hideOptions' : 'survey.showOptions')}
      </button>
      <div id="survey-invite-options" className="survey-invite-options" data-expanded={expanded}>
        <Choices id="improvement" onChoose={onChoose} />
      </div>
    </section>
  );
}

export function SurveyQuiz({ audience, info, firstChoice, onClose, onSuccess }: {
  audience: SurveyAudience;
  info: SurveyTechnicalInfo;
  firstChoice?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, language } = useTranslation();
  const questions = surveyQuestions(audience);
  const [locale] = useState(language);
  const [step, setStep] = useState(firstChoice ? 1 : 0);
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<SurveyAnswers>(() =>
    Object.fromEntries(questions.map(id => [id, id === 'improvement' && firstChoice ? firstChoice : null])));
  const [details, setDetails] = useState<SurveyDetails>({});
  const [comment, setComment] = useState('');
  const [selection, setSelection] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SurveyResult | null>(null);
  const attempt = useRef<{ content: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const timer = useRef<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const dialog = usePromptDialogFocus(onClose, sending);
  const reviewing = step === questions.length;
  const id = questions[step];

  function cancelSelection() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setSelection(null);
  }

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const sent = result === 'success';
  useEffect(() => { heading.current?.focus(); }, [step, sent]);

  function advance(value: string | null) {
    cancelSelection();
    setAnswers(current => ({ ...current, [id]: value }));
    if (value !== 'other') setDetails(({ [id]: _removed, ...rest }) => rest);
    setStep(editing ? questions.length : step + 1);
    setEditing(false);
  }

  function choose(value: string) {
    if (timer.current !== null) return;
    setSelection(value);
    timer.current = window.setTimeout(() => advance(value), 240);
  }

  function goBack() {
    cancelSelection();
    setStep(editing ? questions.length : step - 1);
    setEditing(false);
  }

  const canSend = Object.values(answers).some(value => value !== null);

  async function send() {
    const submit = window.electronAPI?.submitSurvey;
    if (inFlight.current || !canSend || sent || !submit) return;
    inFlight.current = true;
    setSending(true);
    setResult(null);
    try {
      const draft = { locale, audience, answers, details, comment };
      const content = JSON.stringify(draft);
      if (attempt.current?.content !== content) attempt.current = { content, id: crypto.randomUUID() };
      const payload: SurveyDraft = { ...draft, submission_id: attempt.current.id };
      const outcome = await submit(payload);
      setResult(outcome);
      if (outcome === 'success') onSuccess();
    } catch {
      setResult('unavailable');
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/70 p-3"
      onKeyDown={event => event.stopPropagation()}>
      <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="survey-quiz-title"
        aria-busy={sending} className="ui-dialog survey-quiz max-h-[90vh] w-full max-w-2xl overflow-y-auto p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {!reviewing && <p className="mb-1 text-xs text-accent">{t('survey.progress', { current: step + 1 })}</p>}
            <h2 id="survey-quiz-title" ref={heading} tabIndex={-1} className="text-lg font-semibold"
              onKeyDown={event => {
                if (event.key === 'Tab' && event.shiftKey) {
                  const controls = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled)');
                  if (controls?.length) {
                    event.preventDefault();
                    controls[controls.length - 1].focus();
                  }
                }
              }}>
              {sent ? t('survey.thanks') : reviewing ? t('survey.review') : title(t, id)}
            </h2>
          </div>
          <button type="button" className="ui-icon-btn" disabled={sending}
            aria-label={t('survey.close')} onClick={onClose}><X size={18} /></button>
        </div>
        {sent ? (
          <button type="button" className="ui-btn-primary mt-4" onClick={onClose}>{t('survey.close')}</button>
        ) : reviewing ? (
          <fieldset className="mt-3 min-w-0 space-y-3" disabled={sending}>
            <p id="survey-personal-data" className="text-sm opacity-80">{t('survey.avoidPersonalData')}</p>
            <ul className="space-y-2">
              {questions.map((question, index) => {
                const value = answers[question];
                const questionTitle = title(t, question);
                return (
                  <li key={question} className="border-b border-current/15 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{questionTitle}</p>
                        <p className="text-sm opacity-80">{value ? option(t, question, value) : t('survey.skipped')}</p>
                      </div>
                      <button type="button" className="ui-btn-ghost shrink-0"
                        aria-label={t('survey.editQuestion', { question: questionTitle })}
                        onClick={() => { setStep(index); setEditing(true); }}>
                        {t('survey.edit')}
                      </button>
                    </div>
                    {value === 'other' && (
                      <label className="mt-2 block text-sm">
                        {t('survey.detail', { question: questionTitle })}
                        <input className="ui-input mt-1 w-full" type="text" aria-describedby="survey-personal-data"
                          value={details[question] ?? ''} onChange={event => {
                            const text = Array.from(event.target.value).slice(0, SURVEY_DETAIL_LIMIT).join('');
                            setDetails(current => ({ ...current, [question]: text }));
                          }} />
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
            <label className="block text-sm">
              {t('survey.comment')}
              <textarea className="ui-input mt-1 w-full" rows={3} aria-describedby="survey-personal-data survey-comment-count"
                value={comment} onChange={event => setComment(Array.from(event.target.value).slice(0, SURVEY_COMMENT_LIMIT).join(''))} />
            </label>
            <p id="survey-comment-count" className="text-right text-xs tabular-nums">
              {t('survey.commentCount', { count: codePointCount(comment), limit: SURVEY_COMMENT_LIMIT })}
            </p>
            <p className="text-sm opacity-80">{t('survey.privacy', {
              audience: t(`survey.audience.${audience}` as MessageKey),
              version: info.app_version,
              platform: t(`survey.platform.${info.platform}` as MessageKey),
              locale,
            })}</p>
            {!canSend && <p className="text-sm opacity-80">{t('survey.oneRequired')}</p>}
            {result && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{t(`survey.error.${result}` as MessageKey)}</p>}
            <div className="flex justify-end">
              <button type="button" className="ui-btn-primary" disabled={!canSend || sending} onClick={() => void send()}>
                {t(sending ? 'survey.sending' : 'survey.send')}
              </button>
            </div>
          </fieldset>
        ) : (
          <>
            <div className="mt-3">
              <Choices id={id} selected={selection ?? answers[id]} pending={selection !== null} onChoose={choose} />
            </div>
            <div className="mt-4 flex flex-wrap justify-between gap-2">
              <button type="button" className="ui-btn-ghost" disabled={step === 0 && !editing} onClick={goBack}>{t('survey.back')}</button>
              <button type="button" className="ui-btn-ghost" disabled={selection !== null} onClick={() => advance(null)}>{t('survey.skip')}</button>
            </div>
          </>
        )}
      </section>
    </div>, document.body,
  );
}
