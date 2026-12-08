/** Keep one document (and one audio player) alive between lab sections. */
(() => {
    const initializers = [];
    let cleanups = [];
    window.onGrimoirePage = callback => {
        initializers.push(callback);
        document.addEventListener('DOMContentLoaded', () => {
            const cleanup = callback();
            if (typeof cleanup === 'function') cleanups.push(cleanup);
        }, {once:true});
    };
    // Only the server-rendered section scripts use this immediate ready callback.
    window.runGrimoirePageInit = callback => callback();
    const isLabPage = path => /^\/(?:|login|dashboard|about|rules|intro|grimoire|archive|chapter\/\d+|challenge\/\d+)$/.test(path);
    window.navigation?.addEventListener('navigate', event => {
        const url = new URL(event.destination.url);
        if (!event.canIntercept || event.defaultPrevented || event.hashChange || event.downloadRequest != null || event.formData || event.navigationType === 'reload' || url.origin !== location.origin || !isLabPage(url.pathname)) return;
        event.intercept({handler: async () => {
            const status = document.getElementById('lab-link-status');
            if (status) status.textContent = 'OPENING SECTION…';
            try {
                const response = await fetch(url, {credentials:'same-origin', headers:{Accept:'text/html'}, signal:AbortSignal.any([event.signal, AbortSignal.timeout(90000)])});
                if (!response.ok || new URL(response.url).origin !== location.origin) throw Error('Section unavailable');
                const page = new DOMParser().parseFromString(await response.text(), 'text/html');
                const content = page.querySelector('.app-container');
                if (!content || !page.getElementById('main-content')) throw Error('Section unavailable');
                if (event.signal.aborted) return;
                for (const cleanup of cleanups) cleanup();
                cleanups = [];
                if (window.storyEngine?.typewriterTimer) clearInterval(window.storyEngine.typewriterTimer);
                if (window.challengeEngine) window.challengeEngine = new window.challengeEngine.constructor();
                document.querySelector('body > #spell-unlock-modal')?.remove();
                document.querySelectorAll('[data-lab-section-script]').forEach(script => script.remove());
                document.querySelector('.app-container').replaceWith(document.importNode(content, true));
                document.body.className = page.body.className;
                document.title = page.title;
                if (response.redirected) history.replaceState(null, '', new URL(response.url).pathname);
                for (const initialize of initializers) {
                    const cleanup = initialize();
                    if (typeof cleanup === 'function') cleanups.push(cleanup);
                }
                // Core engines, audio and particles remain mounted. Run only the new
                // section's existing inline initialization, never the core scripts again.
                for (const source of page.querySelectorAll('body > script:not([src])')) {
                    const script = document.createElement('script');
                    script.dataset.labSectionScript = '';
                    script.textContent = source.textContent.replaceAll("document.addEventListener('DOMContentLoaded',", 'window.runGrimoirePageInit(');
                    document.body.appendChild(script);
                }
            } catch (error) {
                if (event.signal.aborted) return;
                if (status) status.textContent = 'SECTION UNAVAILABLE · RETRY';
                const message = document.createElement('p');
                message.className = 'flash-alert';
                message.setAttribute('role', 'alert');
                message.textContent = 'This section could not load. Your music is still playing. ';
                const retry = document.createElement('a');
                retry.href = url.href;
                retry.textContent = 'Retry opening the section';
                message.appendChild(retry);
                document.getElementById('main-content').prepend(message);
            }
        }});
    });
})();

/**
 * Main JS Bootstrap for Black Bulls Crypto Grimoire.
 */
window.onGrimoirePage(() => {
    // Sound Toggle Button
    let cleanupSound = () => {};
    const soundBtn = document.getElementById('sound-toggle-btn');
    if (soundBtn) {
        const updateSoundButton = () => {
            const muted = !window.soundEngine || window.soundEngine.isMuted;
            soundBtn.textContent = muted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
            soundBtn.setAttribute('aria-pressed', String(!muted));
            soundBtn.title = muted ? "Play Asta’s speech" : "Pause Asta’s speech";
            soundBtn.setAttribute('aria-label', soundBtn.title);
        };
        updateSoundButton();
        window.addEventListener('grimoire-sound-change', updateSoundButton);
        cleanupSound = () => window.removeEventListener('grimoire-sound-change', updateSoundButton);
        soundBtn.addEventListener('click', async () => {
            if (window.soundEngine && !soundBtn.disabled) {
                soundBtn.disabled = true;
                soundBtn.textContent = 'LOADING SOUND…';
                try {
                    await window.soundEngine.toggleMute();
                    updateSoundButton();
                } catch {
                    updateSoundButton();
                    soundBtn.textContent = '🔇 RETRY SOUND';
                    soundBtn.title = 'Audio could not play. Click to retry.';
                    soundBtn.setAttribute('aria-label', soundBtn.title);
                } finally { soundBtn.disabled = false; }
            }
        });
    }

    // Reset Progress Button
    const resetBtn = document.getElementById('btn-reset-journey');
    if (resetBtn) {
        resetBtn.addEventListener('click', async () => {
            if (confirm('Are you sure you want to reset your Grimoire progress back to Chapter 1?')) {
                try {
                    const resp = await fetch('/api/reset', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}' });
                    const res = await resp.json();
                    if (res.status === 'success') {
                        window.location.href = '/grimoire';
                    }
                } catch (e) {
                    console.error('Reset error:', e);
                }
            }
        });
    }

    // Reduced Motion Support
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.body.classList.add('reduced-motion');
        console.log('Reduced motion mode active.');
    }
    return cleanupSound;
});
