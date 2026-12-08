document.addEventListener('DOMContentLoaded', () => {
    const form=document.getElementById('account-form');
    let mode='login';
    const input=document.getElementById('account-password');
    const button=document.getElementById('account-submit');
    document.querySelectorAll('[data-auth-mode]').forEach(tab=>tab.addEventListener('click',()=>{
        if(form.getAttribute('aria-busy')==='true')return;
        mode=tab.dataset.authMode;
        document.querySelectorAll('[data-auth-mode]').forEach(t=>{const selected=t===tab;t.classList.toggle('selected',selected);t.setAttribute('aria-pressed',String(selected));});
        input.autocomplete=mode==='register'?'new-password':'current-password';
        input.minLength=mode==='register'?15:1;
        button.textContent=mode==='register'?'CREATE SQUAD ACCOUNT':'SIGN IN';
        document.getElementById('auth-heading').textContent=mode==='register'?'Join the Black Bulls.':'Welcome back, knight.';
        document.getElementById('auth-description').textContent=mode==='register'?'Save your progress and earn a place in the squad.':'Continue the journey with your saved squad identity.';
        document.getElementById('password-help').textContent=mode==='register'?'Use at least 15 characters. A unique passphrase works well.':'Keep your password private. No email address is collected.';
        document.getElementById('account-message').textContent='';
    }));
    document.getElementById('show-password')?.addEventListener('click',e=>{
        const show=input.type==='password';input.type=show?'text':'password';e.currentTarget.textContent=show?'Hide':'Show';e.currentTarget.setAttribute('aria-label',show?'Hide password':'Show password');e.currentTarget.setAttribute('aria-pressed',String(show));
    });
    form?.addEventListener('submit',async e=>{
        e.preventDefault();if(button.disabled)return;
        const message=document.getElementById('account-message');button.disabled=true;form.setAttribute('aria-busy','true');message.textContent='Connecting to your Grimoire… The free server may need a minute to wake.';
        try {
            const response=await fetch(`/api/account/${mode}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:document.getElementById('account-username').value,password:input.value,remember:document.getElementById('remember-account').checked}),signal:AbortSignal.timeout(90000)});
            const data=await response.json();
            if(!response.ok||data.status!=='success'){message.textContent=data.message||'Unable to sign in. Please retry.';return;}
            input.value='';location.assign('/dashboard');
        } catch {message.textContent='The account service is unavailable or waking up. Please retry in a minute.';}
        finally {button.disabled=false;form.removeAttribute('aria-busy');}
    });
    document.getElementById('account-logout')?.addEventListener('click',async e=>{
        e.currentTarget.disabled=true;
        try {const r=await fetch('/api/account/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok)location.assign('/');else throw Error();}
        catch{e.currentTarget.disabled=false;document.getElementById('logout-status').textContent='Could not sign out. Please retry.';}
    });
});
