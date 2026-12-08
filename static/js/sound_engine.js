/**
 * Web Audio API Sound Synthesizer for Black Bulls Crypto Grimoire.
 * User-supplied Asta speech plus synthesized challenge cues, enabled by an explicit click.
 */
class GrimoireSoundEngine {
    constructor() {
        this.ctx = null;
        this.isMuted = true;
        this.volume = 0.3;
        this.ambientGain = null;
        this.isInitialized = false;
        this.savedPosition = 0;
        this.positionRestored = false;
        try { this.savedPosition = Number(sessionStorage.getItem('asta-speech-position')) || 0; } catch {}
        this.speech = document.createElement('audio');
        this.speech.id = 'asta-speech-audio';
        this.speech.src = '/static/audio/asta-speech.mp3';
        this.speech.preload = 'none';
        this.speech.loop = true;
        this.wantsSound = false;
        try { this.wantsSound = sessionStorage.getItem('grimoire-sound-enabled') === 'true'; } catch {}
        this.speech.volume = 0.55;
        this.speech.hidden = true;
        document.body.appendChild(this.speech);
        this.speech.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(this.savedPosition) && this.savedPosition > 0 && this.savedPosition < this.speech.duration) {
                this.speech.currentTime = this.savedPosition;
            }
            this.positionRestored = true;
        }, {once:true});
        this.speech.addEventListener('timeupdate', () => this.rememberPosition());
        window.addEventListener('pagehide', () => {
            this.rememberPosition();
            this.speech.pause();
        });
        window.addEventListener('pageshow', () => {
            // A restored history page may contain a preference from before OFF was clicked.
            try { this.wantsSound = sessionStorage.getItem('grimoire-sound-enabled') === 'true'; } catch {}
            if (this.wantsSound) this.startPlayback().catch(() => {});
            else {
                this.isMuted = true;
                this.speech.pause();
                this.ctx?.suspend().catch(() => {});
                window.dispatchEvent(new Event('grimoire-sound-change'));
            }
        });
        // Some browsers require a fresh gesture after a full page navigation.
        // Keep the user's ON preference and retry on their next interaction.
        const unlock = event => {
            if (event.target?.closest?.('#sound-toggle-btn')) return;
            if (this.wantsSound && this.isMuted) this.startPlayback().catch(() => {});
        };
        document.addEventListener('pointerdown', unlock);
        document.addEventListener('keydown', unlock);
        if (this.wantsSound) this.startPlayback().catch(() => {});
    }

    init() {
        if (this.isInitialized) return;
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
            this.isInitialized = true;
        } catch (e) {
            console.warn("Web Audio API not supported:", e);
        }
    }

    playPageFlip() {
        if (this.isMuted || !this.ctx) return;
        this.init();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.08);
        
        gain.gain.setValueAtTime(this.volume * 0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.start(now);
        osc.stop(now + 0.08);
    }

    playSpellCast() {
        if (this.isMuted || !this.ctx) return;
        this.init();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.3);

        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(this.volume * 0.5, now + 0.15);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.3);
    }

    playSuccessChime() {
        if (this.isMuted || !this.ctx) return;
        this.init();
        const now = this.ctx.currentTime;
        
        // Triumphant chord (D4, F#4, A4, D5)
        const freqs = [293.66, 369.99, 440.00, 587.33];
        freqs.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + idx * 0.06);
            
            gain.gain.setValueAtTime(0.01, now + idx * 0.06);
            gain.gain.linearRampToValueAtTime(this.volume * 0.4, now + idx * 0.06 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
            
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            
            osc.start(now + idx * 0.06);
            osc.stop(now + 1.2);
        });
    }

    playFailureSound() {
        if (this.isMuted || !this.ctx) return;
        this.init();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.linearRampToValueAtTime(50, now + 0.4);

        gain.gain.setValueAtTime(this.volume * 0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.4);
    }

    rememberPosition() {
        if (!this.positionRestored) return;
        try { sessionStorage.setItem('asta-speech-position', String(this.speech.currentTime)); } catch {}
    }

    async startPlayback() {
        if (this.pendingPlayback) return this.pendingPlayback;
        this.init();
        this.isMuted = false;
        this.pendingPlayback = (async () => {
            try {
                // Keep play() inside the gesture for browsers with autoplay restrictions.
                const playback = this.speech.play();
                if (this.ctx) this.ctx.resume().catch(() => {});
                await playback;
            } catch (error) {
                this.isMuted = true;
                this.speech.pause();
                throw error;
            } finally {
                this.pendingPlayback = null;
                window.dispatchEvent(new Event('grimoire-sound-change'));
            }
        })();
        return this.pendingPlayback;
    }

    async toggleMute() {
        if (this.isMuted) {
            this.wantsSound = true;
            this.rememberPreference();
            await this.startPlayback();
        } else {
            this.wantsSound = false;
            this.rememberPreference();
            this.isMuted = true;
            this.speech.pause();
            this.rememberPosition();
            if (this.ctx) this.ctx.suspend().catch(() => {});
        }
        return this.isMuted;
    }

    rememberPreference() {
        try { sessionStorage.setItem('grimoire-sound-enabled', String(this.wantsSound)); } catch {}
    }
}

window.soundEngine = new GrimoireSoundEngine();
