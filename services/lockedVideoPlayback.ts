import { clampVideoTime, seekVideo, videoDuration, type VideoTransport } from '../hooks/useVideoScrub';

export interface LockedPlaybackState {
  playing: boolean;
  canContinue: boolean;
}

const END_TOLERANCE = 0.005;
const DRIFT_TOLERANCE = 0.15;

export function createLockedVideoPlayback(
  videos: HTMLVideoElement[],
  reference: HTMLVideoElement,
  onState: (state: LockedPlaybackState) => void,
  onFailure: () => void,
) {
  const shortest = Math.min(...videos.map(videoDuration));
  const longestVideo = videos.reduce((longest, video) => video.duration > longest.duration ? video : longest);
  const longest = longestVideo.duration;
  const hasLongerVideos = longest - shortest > END_TOLERANCE;
  const resumeOnStart = !reference.paused && !reference.ended;
  let leader = reference;
  let time = clampVideoTime(reference.currentTime, shortest);
  let playing = false;
  let extended = false;
  let disposed = false;
  let playRequest = 0;
  const drifting = new Set<HTMLVideoElement>();

  function duration() { return extended ? longest : shortest; }
  function currentTime() { return playing ? clampVideoTime(leader.currentTime, duration()) : time; }
  function atCommonEnd() { return hasLongerVideos && !extended && time >= shortest - END_TOLERANCE; }
  function publish() { onState({ playing, canContinue: !playing && atCommonEnd() }); }

  function pause() {
    if (disposed) return;
    const wasPlaying = playing;
    const position = currentTime();
    playing = false;
    playRequest += 1;
    drifting.clear();
    for (const video of videos) if (!video.paused) video.pause();
    if (wasPlaying) align(position);
    publish();
  }

  function align(target: number) {
    time = target;
    for (const video of videos) seekVideo(video, target);
    drifting.clear();
  }

  function seek(target: number) {
    if (disposed || !Number.isFinite(target)) return;
    const next = clampVideoTime(target, duration());
    if (extended && next < shortest - END_TOLERANCE) {
      extended = false;
      leader = reference;
      if (playing) {
        pause();
        align(next);
        play();
        return;
      }
    }
    if (next >= duration() - END_TOLERANCE) pause();
    align(next);
    if (extended && playing) resumeEligibleVideos(next);
    publish();
  }

  function resumeEligibleVideos(position: number) {
    const request = playRequest;
    for (const video of videos) {
      const end = video.duration - END_TOLERANCE;
      if (!video.paused || position >= end) continue;
      void video.play().catch(() => {
        if (!disposed && request === playRequest && currentTime() < end) pause();
      });
    }
  }

  function play() {
    if (disposed || playing || atCommonEnd()) return;
    if (time >= duration() - END_TOLERANCE) {
      extended = false;
      leader = reference;
      align(0);
    }
    playRequest += 1;
    playing = true;
    publish();
    resumeEligibleVideos(time);
  }

  function setRate(rate: number) {
    if (disposed) return;
    for (const video of videos) video.playbackRate = rate;
  }

  function updateBoundary() {
    if (!playing) return false;
    if (!videos.some(video => !video.seeking && video.currentTime >= duration() - END_TOLERANCE)) return false;
    pause();
    align(duration());
    publish();
    return true;
  }

  function onEnded(event: Event) {
    if (!playing) return;
    const ended = event.currentTarget as HTMLVideoElement;
    if (ended.duration >= duration() - END_TOLERANCE || !extended) {
      pause();
      align(duration());
      publish();
    }
  }

  function onError() {
    pause();
    onFailure();
  }

  const timer = setInterval(() => {
    if (!playing || updateBoundary() || leader.seeking || leader.paused) return;
    const target = currentTime();
    for (const video of videos) {
      if (video === leader || video.seeking || target >= video.duration || Math.abs(video.currentTime - target) <= DRIFT_TOLERANCE) {
        drifting.delete(video);
      } else if (drifting.has(video)) {
        seekVideo(video, target);
        drifting.delete(video);
      } else {
        drifting.add(video);
      }
    }
  }, 250);

  for (const video of videos) {
    video.addEventListener('timeupdate', updateBoundary);
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);
  }

  const transport: VideoTransport = { getTime: currentTime, getDuration: duration, isPlaying: () => playing, seek, play, pause, setRate };
  return {
    transport,
    get clockVideo() { return leader; },
    start() {
      const rate = reference.playbackRate;
      pause();
      align(time);
      setRate(rate);
      if (resumeOnStart) play();
    },
    continueLonger() {
      if (disposed || playing || !atCommonEnd()) return;
      extended = true;
      leader = longestVideo;
      align(shortest);
      play();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(timer);
      for (const video of videos) {
        video.removeEventListener('timeupdate', updateBoundary);
        video.removeEventListener('ended', onEnded);
        video.removeEventListener('error', onError);
      }
    },
  };
}
