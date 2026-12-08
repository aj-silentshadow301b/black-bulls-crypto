/**
 * Main JS Bootstrap for Black Bulls Crypto Grimoire.
 */
document.addEventListener('DOMContentLoaded', () => {
    // Sound Toggle Button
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
});
