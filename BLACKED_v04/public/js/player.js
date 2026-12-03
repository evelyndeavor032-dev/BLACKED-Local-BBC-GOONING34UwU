/* Video playback integration.
   Native HTML5 controls remain the Original theme player.
   Plyr is loaded locally and enabled only while Inspired is selected. */
(() => {
  'use strict';

  const video = document.getElementById('video');
  if (!video) return;

  const hlsSource = video.dataset.hls || '';
  let hlsInstance = null;
  let plyrInstance = null;
  let loadingPlyr = null;
  let themeMode = null;

  if (hlsSource && window.Hls && window.Hls.isSupported()) {
    hlsInstance = new window.Hls();
    hlsInstance.loadSource(hlsSource);
    hlsInstance.attachMedia(video);
  } else if (hlsSource && video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = hlsSource;
  }

  function addStylesheet() {
    if (document.getElementById('bl-plyr-css')) return;
    const link = document.createElement('link');
    link.id = 'bl-plyr-css';
    link.rel = 'stylesheet';
    link.href = '/static/vendor/plyr/plyr.css';
    document.head.appendChild(link);
    const themeSkin = document.createElement('link');
    themeSkin.id = 'bl-plyr-inspired-skin';
    themeSkin.rel = 'stylesheet';
    themeSkin.href = '/static/css/blacked-inspired-plyr.css';
    document.head.appendChild(themeSkin);
  }

  function loadPlyr() {
    if (window.Plyr) return Promise.resolve(window.Plyr);
    if (loadingPlyr) return loadingPlyr;
    loadingPlyr = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/static/vendor/plyr/plyr.min.js';
      script.onload = () => window.Plyr ? resolve(window.Plyr) : reject(new Error('Plyr did not initialize.'));
      script.onerror = () => reject(new Error('Could not load the local Plyr player assets. Run npm install.'));
      document.head.appendChild(script);
    });
    return loadingPlyr;
  }

  function snapshot() {
    return {
      time: Number.isFinite(video.currentTime) ? video.currentTime : 0,
      paused: video.paused,
      muted: video.muted,
      volume: video.volume
    };
  }

  async function enablePlyr() {
    if (plyrInstance) return;
    const state = snapshot();
    addStylesheet();
    try {
      const Plyr = await loadPlyr();
      if (document.body.dataset.blTheme !== 'inspired' || plyrInstance) return;
      plyrInstance = new Plyr(video, {
        controls: [
          'play-large', 'play', 'progress', 'current-time', 'duration',
          'mute', 'volume', 'settings', 'pip', 'fullscreen'
        ],
        settings: ['speed'],
        speed: { selected: 1, options: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] },
        tooltips: { controls: true, seek: true },
        keyboard: { focused: true, global: false },
        hideControls: true,
        resetOnEnd: false
      });
      video.muted = state.muted;
      video.volume = state.volume;
      const restore = () => {
        if (Number.isFinite(state.time) && state.time > 0) {
          try { video.currentTime = state.time; } catch (_) {}
        }
        if (!state.paused) video.play().catch(() => {});
      };
      if (video.readyState >= 1) restore();
      else video.addEventListener('loadedmetadata', restore, { once: true });
    } catch (error) {
      console.error('[BLACKED Local] Inspired player could not start:', error);
      const note = document.getElementById('blPlayerNotice');
      if (note) note.textContent = 'Enhanced player assets are missing. Run npm install, then restart BLACKED Local.';
    }
  }

  function disablePlyr() {
    if (!plyrInstance) return;
    const state = snapshot();
    try { plyrInstance.destroy(); } catch (error) { console.warn('Plyr cleanup:', error); }
    plyrInstance = null;
    video.controls = true;
    video.muted = state.muted;
    video.volume = state.volume;
    if (Number.isFinite(state.time) && state.time > 0) {
      try { video.currentTime = state.time; } catch (_) {}
    }
    if (!state.paused) video.play().catch(() => {});
  }

  function applyTheme() {
    const next = document.body.dataset.blTheme === 'inspired' ? 'inspired' : 'original';
    if (next === themeMode) return;
    themeMode = next;
    if (next === 'inspired') enablePlyr();
    else disablePlyr();
  }

  document.addEventListener('bl-theme-change', applyTheme);
  applyTheme();
})();
