import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { usePromptDialogFocus } from '../hooks/usePromptDialogFocus';
import { useTranslation, type MessageKey, type Translate } from '../i18n/useTranslation';
import {
  codePointCount, SURVEY_BODY_LIMIT, SURVEY_COMMENT_LIMIT, SURVEY_DETAIL_LIMIT, SURVEY_VERSION,
  surveyBodySize, surveyDetailPrompt, surveyExclusiveOptions, surveyOptionGroup, surveyOptions,
  surveyQuestions, surveySelectedOptions, surveyTextQuestions,
  type SurveyAnswer, type SurveyAnswers, type SurveyAudience, type SurveyDetails, type SurveyDraft,
  type SurveyQuestion, type SurveyResult, type SurveyTechnicalInfo, type SurveyTextQuestion,
} from '../utils/surveyContract.mjs';
import './Survey.css';
import { saveSurveyProgress, type SurveyProgress } from '../utils/surveyProgress';

const title = (t: Translate, id: SurveyQuestion) => t(`survey.question.${id}` as MessageKey);
const option = (t: Translate, id: SurveyQuestion, value: string) => {
  const group = surveyOptionGroup(id, value);
  return t(`survey.option.${group === 'features' && id !== 'interest_feature' ? 'featureShort' : group}.${value}` as MessageKey);
};
const limitText = (text: string, limit: number) => Array.from(text).slice(0, limit).join('');
const isTextQuestion = (question: SurveyQuestion): question is SurveyTextQuestion =>
  surveyTextQuestions.includes(question);

const compactQuestions: SurveyQuestion[] = ['generators', 'discovery'];
const featureQuestions: SurveyQuestion[] = [
  'interest_feature', 'useful_feature', 'blocked_feature', 'tried_features', 'closest_feature', 'purchase_feature',
];

function Choices({ id, selected, pending, onChoose }: {
  id: Exclude<SurveyQuestion, SurveyTextQuestion>;
  selected?: SurveyAnswer;
  pending?: boolean;
  onChoose: (value: string) => void;
}) {
  const { t } = useTranslation();
  const multiple = Boolean(surveyExclusiveOptions[id]);
  // Keep accepting earlier v2 submissions with these IDs on the Worker.
  const options = id === 'previous_tool' || id === 'preferred_tool'
    ? surveyOptions[id].filter(value => value !== 'ai_manager' && value !== 'specialized')
    : surveyOptions[id];
  const features = featureQuestions.includes(id)
    ? options.filter(value => surveyOptionGroup(id, value) === 'features') : [];
  const renderChoice = (value: string) => multiple ? (
    <label key={value} className="ui-btn survey-choice survey-multiple-choice">
      <input type="checkbox" checked={Array.isArray(selected) && selected.includes(value)}
        onChange={() => onChoose(value)} />
      <span>{option(t, id, value)}</span>
    </label>
  ) : (
    <button key={value} type="button" className="ui-btn survey-choice"
      aria-pressed={selected === value} aria-disabled={pending || undefined} onClick={() => onChoose(value)}>
      {option(t, id, value)}
    </button>
  );
  const gridClass = compactQuestions.includes(id) ? 'survey-choices survey-choices-compact' : 'survey-choices';
  return (
    <div role={multiple ? 'group' : undefined} aria-labelledby={multiple ? 'survey-quiz-title' : undefined}>
      <div className={gridClass}>{(features.length ? features : options).map(renderChoice)}</div>
      {features.length > 0 && options.length > features.length && (
        <div className="survey-choices survey-choices-secondary">
          {options.filter(value => !features.includes(value)).map(renderChoice)}
        </div>
      )}
    </div>
  );
}

function OptionalDetail({ id, label, value, onChange }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(Boolean(value));
  return (
    <div className="mt-2 text-sm">
      <button type="button" className="ui-btn-ghost" aria-expanded={expanded}
        aria-controls={id} onClick={() => setExpanded(current => !current)}>
        <span aria-hidden="true">{expanded ? '− ' : '+ '}</span>{label}
      </button>
      <div hidden={!expanded}>
        <input id={id} className="ui-input mt-1 w-full" type="text" aria-label={label}
          aria-describedby="survey-personal-data" value={value}
          onChange={event => onChange(limitText(event.target.value, SURVEY_DETAIL_LIMIT))} />
      </div>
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
          <h2 id="survey-invite-title" className="text-sm font-semibold">{title(t, 'first_goal')}</h2>
          <p className="text-xs opacity-75">{t('survey.inviteHint')} · {t('survey.anonymous')}</p>
        </div>
        <div className="flex flex-wrap gap-1 text-xs">
          {audience === 'pro' && <button type="button" className="ui-btn-ghost" onClick={onAnsweredByEmail}>{t('survey.answeredByEmail')}</button>}
          <button type="button" className="ui-btn-ghost" onClick={onDismiss}>{t('survey.dismiss')}</button>
        </div>
      </div>
      <div id="survey-invite-options" className="survey-invite-options" data-expanded={expanded}>
        <Choices id="first_goal" onChoose={onChoose} />
      </div>
      <button type="button" className="ui-btn survey-invite-toggle" aria-expanded={expanded}
        aria-controls="survey-invite-options" onClick={() => setExpanded(value => !value)}>
        {t(expanded ? 'survey.hideOptions' : 'survey.showOptions')}
      </button>
    </section>
  );
}

export function SurveyQuiz({ audience, info, firstChoice, progress, onClose, onSuccess }: {
  audience: SurveyAudience;
  info: SurveyTechnicalInfo;
  firstChoice?: string;
  progress?: SurveyProgress;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, language } = useTranslation();
  const [locale] = useState(language);
  const [step, setStep] = useState(progress?.step ?? (firstChoice ? 1 : 0));
  const [editing, setEditing] = useState(progress?.editing ?? false);
  const [answers, setAnswers] = useState<SurveyAnswers>(() => progress?.answers ?? (firstChoice ? { first_goal: firstChoice } : {}));
  const [details, setDetails] = useState<SurveyDetails>(progress?.details ?? {});
  const [comment, setComment] = useState(progress?.comment ?? '');
  const [selection, setSelection] = useState<SurveyAnswer>(progress?.selection ?? null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SurveyResult | null>(null);
  const attempt = useRef<{ content: string; id: string } | null>(progress?.attempt ?? null);
  const inFlight = useRef(false);
  const timer = useRef<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const dialog = usePromptDialogFocus(onClose, sending);
  const questions = surveyQuestions(audience, answers);
  const reviewing = step === questions.length;
  const id = questions[step];
  const selected = selection ?? answers[id];
  const exclusive = surveyExclusiveOptions[id];

  function cancelSelection() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setSelection(null);
  }

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const sent = result === 'success';
  const savedSelection = exclusive || isTextQuestion(id) ? selection : null;
  useEffect(() => {
    if (!sent) saveSurveyProgress({ audience, step, editing, answers, details, comment,
      selection: savedSelection, attempt: attempt.current });
  }, [sent, audience, step, editing, answers, details, comment, savedSelection, sending]);
  useEffect(() => {
    heading.current?.focus();
    if (dialog.current) dialog.current.scrollTop = 0;
  }, [step, sent, dialog]);

  function advance(value: SurveyAnswer) {
    cancelSelection();
    const updated = { ...answers, [id]: value };
    const oldFollowUp = questions[questions.length - 1];
    const newFollowUp = surveyQuestions(audience, updated)[questions.length - 1];
    const changedFollowUp = oldFollowUp !== newFollowUp;
    if (changedFollowUp) delete updated[oldFollowUp];
    const keptOptions = surveySelectedOptions(value);
    setDetails(current => Object.fromEntries(Object.entries(current).filter(([key]) => {
      const [question, optionId] = key.split('.');
      if (changedFollowUp && question === oldFollowUp) return false;
      return question !== id || keptOptions.includes(optionId);
    })));
    setAnswers(updated);
    const nextStep = changedFollowUp ? questions.length - 1 : questions.length;
    setStep(editing ? nextStep : step + 1);
    setEditing(false);
    setResult(null);
  }

  function choose(value: string) {
    if (exclusive) {
      const values = surveySelectedOptions(selected);
      if (values.includes(value)) setSelection(values.filter(current => current !== value));
      else if (exclusive.includes(value)) setSelection([value]);
      else setSelection([...values.filter(current => !exclusive.includes(current)), value]);
      return;
    }
    if (timer.current !== null) return;
    setSelection(value);
    timer.current = window.setTimeout(() => advance(value), 240);
  }

  function goBack() {
    cancelSelection();
    setStep(editing ? questions.length : step - 1);
    setEditing(false);
  }

  const draft = {
    locale, audience,
    answers: Object.fromEntries(questions.map(question => [question, answers[question] ?? null])),
    details: Object.fromEntries(Object.entries(details).filter(([, value]) => value.trim())),
    comment,
  };
  const canSend = Object.values(draft.answers).some(value => value !== null);
  const tooLarge = reviewing && surveyBodySize(JSON.stringify({
    survey_version: SURVEY_VERSION, ...info, ...draft,
    submission_id: '00000000-0000-4000-8000-000000000000',
  })) > SURVEY_BODY_LIMIT;

  async function send() {
    const submit = window.electronAPI?.submitSurvey;
    if (inFlight.current || !canSend || tooLarge || sent || !submit) return;
    inFlight.current = true;
    setSending(true);
    setResult(null);
    try {
      const content = JSON.stringify(draft);
      if (attempt.current?.content !== content) attempt.current = { content, id: crypto.randomUUID() };
      const payload: SurveyDraft = { ...draft, submission_id: attempt.current.id };
      const outcome = await submit(payload);
      setResult(outcome);
      if (outcome === 'success') {
        saveSurveyProgress(null);
        onSuccess();
      }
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
                  const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>(
                    'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)',
                  ) ?? []).filter(control => control.getClientRects().length > 0);
                  if (controls.length) {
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
                const options = isTextQuestion(question) ? [] : surveySelectedOptions(value);
                const summary = value == null ? t('survey.skipped') : isTextQuestion(question)
                  ? value : new Intl.ListFormat(language).format(options.map(item => option(t, question, item)));
                return (
                  <li key={question} className="border-b border-current/15 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 break-words">
                        <p className="text-sm font-medium">{questionTitle}</p>
                        <p className="whitespace-pre-wrap text-sm opacity-80">{summary}</p>
                      </div>
                      <button type="button" className="ui-btn-ghost shrink-0"
                        aria-label={t('survey.editQuestion', { question: questionTitle })}
                        onClick={() => { setStep(index); setEditing(true); }}>
                        {t('survey.edit')}
                      </button>
                    </div>
                    {options.map(item => {
                      const prompt = surveyDetailPrompt(question, item);
                      if (!prompt) return null;
                      const key = `${question}.${item}`;
                      return (
                        <OptionalDetail key={key} id={`survey-detail-${key}`}
                          label={t(`survey.detail.${prompt}` as MessageKey)}
                          value={details[key] ?? ''} onChange={text => {
                            setDetails(current => ({ ...current, [key]: text }));
                            setResult(null);
                          }} />
                      );
                    })}
                  </li>
                );
              })}
            </ul>
            <label className="block text-sm">
              {t('survey.comment')}
              <textarea className="ui-input mt-1 w-full" rows={3} placeholder={t('survey.commentPrompt')}
                aria-describedby="survey-personal-data survey-comment-count"
                value={comment} onChange={event => {
                  setComment(limitText(event.target.value, SURVEY_COMMENT_LIMIT));
                  setResult(null);
                }} />
            </label>
            <p id="survey-comment-count" className="text-right text-xs tabular-nums">
              {t('survey.commentCount', { count: codePointCount(comment), limit: SURVEY_COMMENT_LIMIT })}
            </p>
            <details className="text-sm">
              <summary tabIndex={0} className="cursor-pointer font-medium">{t('survey.anonymous')} · {t('survey.dataIncluded')}</summary>
              <p className="mt-1 opacity-80">{t('survey.privacy', {
              audience: t(`survey.audience.${audience}` as MessageKey),
              version: info.app_version,
              platform: t(`survey.platform.${info.platform}` as MessageKey),
              locale,
              })}</p>
            </details>
            {!canSend && <p className="text-sm opacity-80">{t('survey.oneRequired')}</p>}
            {(tooLarge || result) && <p role="alert" className="text-sm text-red-600 dark:text-red-300">
              {t(`survey.error.${tooLarge ? 'tooLarge' : result}` as MessageKey)}
            </p>}
            <div className="flex justify-end">
              <button type="button" className="ui-btn-primary" disabled={!canSend || tooLarge || sending}
                onClick={() => void send()}>
                {t(sending ? 'survey.sending' : 'survey.send')}
              </button>
            </div>
          </fieldset>
        ) : (
          <>
            <div className="mt-3" key={id}>
              {id === 'context' && <p className="mb-2 text-sm opacity-80">{t('survey.selectMultiple')}</p>}
              {isTextQuestion(id) ? (
                <>
                  <p id="survey-text-privacy" className="text-sm opacity-80">{t('survey.avoidPersonalData')}</p>
                  <textarea className="ui-input mt-1 w-full" rows={4} aria-labelledby="survey-quiz-title"
                    aria-describedby="survey-text-privacy survey-text-count"
                    value={typeof selected === 'string' ? selected : ''}
                    onChange={event => setSelection(limitText(event.target.value, SURVEY_COMMENT_LIMIT))} />
                  <p id="survey-text-count" className="text-right text-xs tabular-nums">
                    {t('survey.commentCount', { count: typeof selected === 'string' ? codePointCount(selected) : 0,
                      limit: SURVEY_COMMENT_LIMIT })}
                  </p>
                </>
              ) : <Choices id={id} selected={selected} pending={timer.current !== null} onChoose={choose} />}
            </div>
            <div className="mt-4 flex flex-wrap justify-between gap-2">
              <button type="button" className="ui-btn-ghost" disabled={step === 0 && !editing} onClick={goBack}>
                {t('survey.back')}
              </button>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="ui-btn-ghost" disabled={timer.current !== null}
                  onClick={() => advance(null)}>{t('survey.skip')}</button>
                {(exclusive || isTextQuestion(id)) && (
                  <button type="button" className="ui-btn-primary"
                    disabled={Array.isArray(selected) ? selected.length === 0 : !selected?.trim()}
                    onClick={() => advance(selected ?? null)}>{t('survey.continue')}</button>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>, document.body,
  );
}
