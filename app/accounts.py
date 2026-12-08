"""Persistent account identity and versioned progress, backed by a private D1 bridge."""
import hashlib
import hmac
import json
import os
import re
import threading
import time
import uuid
from datetime import datetime, timedelta
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from flask import Blueprint, current_app, g, jsonify, render_template, request, session, make_response
from werkzeug.security import generate_password_hash, check_password_hash
from app.database import db
from app.models import User, PlayerProgress, HintUsage, UnlockedSpell, Achievement, ChallengeAttempt

bp = Blueprint('accounts', __name__)
_lock = threading.RLock()
_dummy = generate_password_hash('dummy-not-a-user-password')
MODELS = {'progress': PlayerProgress, 'hints': HintUsage, 'spells': UnlockedSpell, 'achievements': Achievement}
FIELDS = {'progress': ['chapter_id', 'status', 'score', 'solved_at'], 'hints': ['challenge_id', 'hint_index'], 'spells': ['chapter_id', 'spell_name', 'spell_desc'], 'achievements': ['badge_key', 'title', 'description']}

class StoreError(Exception):
    pass

def store(action, **payload):
    adapter = current_app.config.get('ACCOUNT_STORE')
    if adapter:
        return adapter(action, **payload)
    secret = os.environ.get('ACCOUNT_STORE_SECRET', '')
    endpoint = os.environ.get('ACCOUNT_STORE_URL', '')
    if not secret or not endpoint:
        raise StoreError('Account storage unavailable')
    body = json.dumps(dict(action=action, ts=int(time.time()), **payload), separators=(',', ':')).encode()
    signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    try:
        req = Request(endpoint, data=body, headers={'Content-Type':'application/json', 'Accept':'application/json', 'User-Agent':'BlackBullsAccountService/1.0', 'X-Lab-Signature':signature})
        with urlopen(req, timeout=20) as response:
            result = json.loads(response.read(65536))
        if not result.get('ok'):
            raise StoreError('Account service rejected operation')
        return result
    except HTTPError as exc:
        try:
            reason = json.loads(exc.read(2048)).get('error', 'unavailable')
        except Exception:
            reason = 'non_json_response'
        current_app.logger.warning('Account storage HTTP %s (%s)', exc.code, reason)
        raise StoreError('Account storage unavailable') from exc
    except Exception as exc:
        current_app.logger.warning('Account storage transport error (%s)', type(exc).__name__)
        raise StoreError('Account storage unavailable') from exc

def export_state(user):
    state = {'current_chapter': user.current_chapter}
    for name, model in MODELS.items():
        state[name] = []
        for row in model.query.filter_by(user_id=user.id).all():
            item = {field:getattr(row, field) for field in FIELDS[name]}
            for field, value in item.items():
                if isinstance(value, datetime): item[field] = value.isoformat()
            state[name].append(item)
    return state

def hydrate(account):
    from app.services.progress_service import ProgressService
    user = ProgressService.get_or_create_user(session_id=account['id'])
    user.username = account['username']
    state = account.get('state')
    if state:
        for model in (*MODELS.values(), ChallengeAttempt):
            model.query.filter_by(user_id=user.id).delete(synchronize_session=False)
        user.current_chapter = state.get('current_chapter', 1)
        for name, model in MODELS.items():
            for item in state.get(name, []):
                values = {field:item.get(field) for field in FIELDS[name]}
                if values.get('solved_at'): values['solved_at'] = datetime.fromisoformat(values['solved_at'])
                db.session.add(model(user_id=user.id, **values))
    db.session.commit()
    g.account_user, g.account = user, account
    return user

def init_accounts(app):
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)
    app.register_blueprint(bp)

    @app.before_request
    def restore_account():
        if request.path.startswith('/static/') or request.path == '/healthz': return
        if session.get('account_id') or request.path.startswith('/api/account/'):
            _lock.acquire()
            g.account_lock = True
        account_id = session.get('account_id')
        if account_id:
            account = store('get_id', id=account_id).get('account')
            if not account:
                session.clear()
                return jsonify(status='error', message='Please sign in again.'), 401
            hydrate(account)

    @app.after_request
    def persist_account(response):
        if getattr(g, 'account', None) and not getattr(g, 'skip_save', False) and request.method == 'POST' and response.status_code < 400:
            try:
                result = store('save', id=g.account['id'], version=g.account['version'], state=export_state(g.account_user))
                if not result.get('saved'):
                    return make_response(jsonify(status='error', message='Your progress changed in another tab. Reload before trying again.'), 409)
            except StoreError:
                return make_response(jsonify(status='error', message='Progress could not be saved. Please retry before leaving.'), 503)
        return response

    @app.teardown_request
    def release_account_lock(error):
        if getattr(g, 'account_lock', False):
            db.session.remove()
            _lock.release()

    @app.errorhandler(StoreError)
    def store_error(error):
        return jsonify(status='error', message='Account service is unavailable. Please retry shortly.'), 503

@bp.get('/login')
def login_page():
    return render_template('login.html')

@bp.post('/api/account/<action>')
def account_action(action):
    from app.services.progress_service import ProgressService
    if action == 'logout':
        session.clear()
        g.skip_save = True
        return jsonify(status='success')
    if action not in ('login', 'register'):
        return jsonify(status='error', message='Unknown action.'), 404
    data = request.get_json(silent=True)
    if not isinstance(data, dict): return jsonify(status='error', message='Invalid request.'), 400
    username, password = data.get('username', ''), data.get('password', '')
    if not isinstance(username, str) or not re.fullmatch(r'[A-Za-z0-9_]{3,24}', username) or not isinstance(password, str) or not 1 <= len(password) <= 128:
        return jsonify(status='error', message='Use a 3–24 character username containing letters, numbers or underscores.'), 400
    # Both the IP and account name have durable limits; client-supplied proxy headers are never trusted here.
    peer = request.remote_addr or 'unknown'
    forwarded = request.headers.get('X-Lab-Client-IP', '')
    secret = os.environ.get('ACCOUNT_STORE_SECRET', '')
    if forwarded and secret and hmac.compare_digest(request.headers.get('X-Lab-Client-Signature', ''), hmac.new(secret.encode(), forwarded.encode(), hashlib.sha256).hexdigest()):
        peer = forwarded
    for category, value in [('peer', peer), ('username', username.lower())]:
        key = hashlib.sha256((category + value).encode()).hexdigest()
        if not store('rate', key=key).get('allowed'):
            return jsonify(status='error', message='Too many attempts. Please try again in 15 minutes.'), 429
    if action == 'register':
        if len(password) < 15:
            return jsonify(status='error', message='Choose a password with at least 15 characters.'), 400
        user = ProgressService.get_or_create_user()
        state = export_state(user)
        result = store('create', id=str(uuid.uuid4()), username=username, password_hash=generate_password_hash(password), state=state)
        if not result.get('created'):
            return jsonify(status='error', message='That username is unavailable.'), 409
        account = result['account']
    else:
        account = store('get_name', username=username).get('account')
        valid = check_password_hash(account['password_hash'] if account else _dummy, password)
        if not valid or not account:
            return jsonify(status='error', message='Username or password is incorrect.'), 401
    session.clear()
    session['account_id'] = account['id']
    session.permanent = data.get('remember') is True
    hydrate(account)
    g.skip_save = True
    return jsonify(status='success', username=account['username'])
