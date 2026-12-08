window.onGrimoirePage(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const toggle = document.getElementById('effects-toggle');
    let enabled = !reduced.matches;
    try { enabled = enabled && localStorage.getItem('blackbulls-effects') !== 'off'; } catch {}
    function updateEffects() { document.body.classList.toggle('effects-off', !enabled); toggle.textContent = enabled ? 'FX ON' : 'FX OFF'; toggle.setAttribute('aria-pressed', String(enabled)); }
    toggle.addEventListener('click', () => { enabled = !enabled; updateEffects(); try { localStorage.setItem('blackbulls-effects', enabled ? 'on' : 'off'); } catch {} });
    const motionChange = e => { if (e.matches) { enabled = false; updateEffects(); } };
    reduced.addEventListener('change', motionChange); updateEffects();
    const start = Date.now();
    const clock = setInterval(() => { if (document.hidden) return; const s = Math.floor((Date.now() - start) / 1000); document.getElementById('lab-session-clock').textContent = `SESSION ${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`; }, 1000);
    function connection() { document.getElementById('lab-link-status').textContent = navigator.onLine ? 'LAB READY' : 'BROWSER OFFLINE'; }
    addEventListener('online', connection); addEventListener('offline', connection); connection();
    const observer = new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { e.target.classList.add('fx-visible'); observer.unobserve(e.target); } }, {threshold:0.08});
    document.querySelectorAll('.chapter-node-card,.preview-card,.journey-stats').forEach(el => { el.classList.add('fx-reveal'); observer.observe(el); });
    const original = document.getElementById('ciphertext-raw')?.textContent.trim(); let current = original;
    document.querySelectorAll('[data-analyze]').forEach(button => button.addEventListener('click', () => {
        const output = document.getElementById('analyzer-output');
        try {
            switch (button.dataset.analyze) {
                case 'base64': current = new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(current.replace(/\s/g,'')), c=>c.charCodeAt(0))); break;
                case 'hex': { const v = current.replace(/\s/g,''); if (!v.length || v.length % 2 || !/^[0-9a-f]+$/i.test(v)) throw Error(); current = new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(v.match(/../g), c=>parseInt(c,16))); break; }
                case 'rot13': current = current.replace(/[a-z]/gi,c=>String.fromCharCode(c.charCodeAt(0)+(c.toLowerCase()<='m'?13:-13))); break;
                default: current = original;
            }
            output.textContent = current; output.classList.remove('analyzer-error');
        } catch { output.textContent = 'Valid encoded UTF-8 text is needed. Try another transform or reset.'; output.classList.add('analyzer-error'); }
    }));
    const status = document.getElementById('submission-status-msg'); if (status) { status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); }
    const input = document.getElementById('flag-input-field'); if (input) { input.maxLength = 512; input.spellcheck = false; input.setAttribute('aria-label','Flag solution in OFFHA format'); }
    return () => { clearInterval(clock); observer.disconnect(); reduced.removeEventListener('change', motionChange); removeEventListener('online', connection); removeEventListener('offline', connection); };
});
