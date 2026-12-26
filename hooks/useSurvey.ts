import { useCallback, useEffect, useRef, useState } from 'react';
import { useLicenseStore } from '../store/useLicenseStore';
import { canInviteToSurvey, observeSurveySession, readSurveyState, surveyAudience, writeSurveyState } from '../utils/surveyEligibility';
import type { SurveyAudience, SurveyTechnicalInfo } from '../utils/surveyContract.mjs';

import { readSurveyProgress, saveSurveyProgress, type SurveyProgress } from '../utils/surveyProgress';

type SurveySession = { audience: SurveyAudience; firstChoice?: string; progress?: SurveyProgress };

export function useSurvey(options: {
  settingsReady: boolean;
  licenseReady: boolean;
  libraryOpen: boolean;
  inviteLocation: boolean;
  blockingModal: boolean;
  busy: boolean;
  priorityNotice: boolean;
  onboardingVisible: boolean;
}) {
  const [info, setInfo] = useState<SurveyTechnicalInfo | null>(null);
  const [local, setLocal] = useState(() => readSurveyState(window.localStorage));
  const [now, setNow] = useState(Date.now);
  const [session, setSession] = useState<SurveySession | null>(null);
  const [hasProgress, setHasProgress] = useState(() => Boolean(readSurveyProgress()));
  const [resumeHint, setResumeHint] = useState(false);
  const [shownHere, setShownHere] = useState(false);
  const [priorityReserved, setPriorityReserved] = useState(false);
  const onboardingReserved = useRef(false);
  const [onboardingHadPriority] = useState(() => local?.onboardingHadPriority === true);
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  const trial = useLicenseStore(state => state.trial);
  const status = useLicenseStore(state => state.licenseStatus);
  const licenseKnown = useLicenseStore(state => state.licenseStatusKnown);
  const trialKnown = useLicenseStore(state => state.trialStatusKnown);
  const noticeDismissed = useLicenseStore(state => state.trialExpiredNoticeDismissed);
  const paid = status === 'pro' || status === 'lifetime';
  const audience = options.licenseReady && licenseKnown && (paid || trialKnown)
    ? surveyAudience(status, trial, now) : null;
  const priority = options.priorityNotice || (audience === 'trial_expired' && trial.state === 'expired' && !noticeDismissed);

  useEffect(() => {
    let active = true;
    void window.electronAPI?.getSurveyInfo?.().then(result => {
      if (active) setInfo(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!info) return;
    const updateVisibility = () => {
      setVisible(document.visibilityState === 'visible');
      setNow(Date.now());
    };
    document.addEventListener('visibilitychange', updateVisibility);
    const timer = window.setInterval(updateVisibility, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      window.clearInterval(timer);
    };
  }, [info]);

  useEffect(() => {
    if (priority) setPriorityReserved(true);
  }, [priority]);

  useEffect(() => {
    if (!info || !options.settingsReady) return;
    const saved = readSurveyState(window.localStorage);
    if (!saved) return;
    const canSeeOnboarding = options.onboardingVisible && visible && !options.blockingModal && !priority;
    if (canSeeOnboarding && !onboardingHadPriority) onboardingReserved.current = true;
    const next = observeSurveySession(saved, audience, options.libraryOpen && visible, canSeeOnboarding, now);
    if (JSON.stringify(next) !== JSON.stringify(saved)) writeSurveyState(window.localStorage, next);
    setLocal(next);
  }, [info, options.settingsReady, options.onboardingVisible, options.blockingModal,
    options.libraryOpen, visible, priority, audience, now, onboardingHadPriority]);

  const complete = useCallback(() => {
    saveSurveyProgress(null);
    setHasProgress(false);
    setResumeHint(false);
    const saved = readSurveyState(window.localStorage);
    if (!saved) return;
    const next = { ...saved, completed: true };
    writeSurveyState(window.localStorage, next);
    setLocal(next);
  }, []);

  const markVisible = useCallback(() => {
    const saved = readSurveyState(window.localStorage);
    if (!saved || saved.invited) return;
    writeSurveyState(window.localStorage, { ...saved, invited: true });
    setLocal({ ...saved, invited: true });
    setShownHere(true);
  }, []);

  const showInvite = Boolean(info && local && audience && options.settingsReady && options.inviteLocation
    && visible && !options.busy && !options.blockingModal
    && !(audience === 'pro' && local.paid === false)
    && canInviteToSurvey(shownHere ? { ...local, invited: false } : local, audience, trial, now,
      priority || priorityReserved, onboardingReserved.current || (options.onboardingVisible && !onboardingHadPriority)));

  const open = useCallback((firstChoice?: string) => {
    if (!info || !audience || !options.settingsReady || options.blockingModal
      || readSurveyState(window.localStorage)?.completed) return;
    const progress = readSurveyProgress();
    setResumeHint(false);
    setSession(previous => previous ?? { audience: progress?.audience ?? audience, firstChoice, progress: progress ?? undefined });
  }, [info, audience, options.settingsReady, options.blockingModal]);

  useEffect(() => window.electronAPI?.onMenuOpenSurvey?.(() => open()), [open]);

  const dismiss = useCallback(() => {
    const saved = readSurveyState(window.localStorage);
    if (!saved || saved.completed || saved.dismissed) return;
    const next = { ...saved, dismissed: true };
    writeSurveyState(window.localStorage, next);
    setLocal(next);
  }, []);

  const close = useCallback(() => {
    const saved = Boolean(readSurveyProgress());
    setHasProgress(saved);
    setResumeHint(saved);
    setSession(null);
    dismiss();
  }, [dismiss]);

  const discard = useCallback(() => {
    saveSurveyProgress(null);
    setHasProgress(false);
    setResumeHint(false);
  }, []);

  useEffect(() => {
    if (!resumeHint) return;
    const timer = window.setTimeout(() => setResumeHint(false), 8000);
    return () => window.clearTimeout(timer);
  }, [resumeHint]);

  return { info, audience, session, showInvite, open, close, dismiss, markVisible, complete,
    hasProgress, resumeHint, discard, completed: Boolean(local?.completed) };
}
