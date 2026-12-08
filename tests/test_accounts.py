import base64
import copy
import unittest
from pathlib import Path
import json
from app import create_app
from app.database import db

class MemoryStore:
    def __init__(self):
        self.accounts={}; self.limited=False; self.conflict=False
    def __call__(self, action, **data):
        if action=='rate': return {'ok':True,'allowed':not self.limited}
        if action=='get_id': return {'ok':True,'account':copy.deepcopy(self.accounts.get(data['id']))}
        if action=='get_name': return {'ok':True,'account':copy.deepcopy(next((x for x in self.accounts.values() if x['username'].lower()==data['username'].lower()),None))}
        if action=='create':
            if any(x['username'].lower()==data['username'].lower() for x in self.accounts.values()): return {'ok':True,'created':False}
            row=dict(data,version=0); self.accounts[row['id']]=copy.deepcopy(row)
            return {'ok':True,'created':True,'account':row}
        if action=='save':
            row=self.accounts[data['id']]
            if self.conflict or row['version']!=data['version']: return {'ok':True,'saved':False}
            row['state']=copy.deepcopy(data['state']); row['version']+=1
            return {'ok':True,'saved':True}
        raise AssertionError(action)

class TestAccounts(unittest.TestCase):
    def setUp(self):
        self.store=MemoryStore(); self.app=self.make_app(); self.client=self.app.test_client()
    def make_app(self):
        adapter=self.store
        class TestConfig:
            TESTING=True
            SECRET_KEY='tests-only-stable-key'
            SQLALCHEMY_DATABASE_URI='sqlite://'
            SQLALCHEMY_TRACK_MODIFICATIONS=False
            ADMIN_PASSCODE=''
            ACCOUNT_STORE=adapter
        return create_app(TestConfig)
    def register(self, client=None, username='AstaKnight'):
        return (client or self.client).post('/api/account/register',json={'username':username,'password':'a long unique test passphrase','remember':True})
    def test_saved_progress_survives_new_app_and_login(self):
        data=json.loads((Path(__file__).resolve().parents[1]/'data/challenges.json').read_text())
        answer=base64.b64decode(base64.b64decode(data[0]['ciphertext'])).decode()
        self.assertTrue(self.client.post('/api/submit',json={'chapter_id':1,'flag':answer}).json['is_correct'])
        self.assertEqual(self.register().status_code,200)
        row=next(iter(self.store.accounts.values()))
        self.assertTrue(row['password_hash'].startswith('scrypt:'))
        self.assertNotIn('a long unique test passphrase',json.dumps(row))
        self.assertEqual(self.client.get('/api/progress').json['stats']['solved_count'],1)
        self.client.post('/api/hint',json={'chapter_id':2,'hint_index':1})
        self.client.post('/api/account/logout',json={})
        # A new Flask app has an empty SQLite DB but the external account store survives.
        other_app=self.make_app(); other=other_app.test_client()
        result=other.post('/api/account/login',json={'username':'astaknight','password':'a long unique test passphrase','remember':True})
        self.assertEqual(result.status_code,200)
        self.assertIn('HttpOnly',result.headers['Set-Cookie'])
        stats=other.get('/api/progress').json['stats']
        self.assertEqual(stats['solved_count'],1)
        self.assertEqual(stats['spells_count'],1)
        self.assertTrue(any(a['key']=='FIRST_SPELL' for a in stats['achievements']))
        self.assertEqual(other.get('/api/challenge/2').json['challenge']['unlocked_hints'][0]['index'],1)
        other.post('/api/account/logout',json={})
        self.assertEqual(other.get('/api/challenge/2').status_code,403)
    def test_validation_isolation_limits_and_conflicts(self):
        self.assertEqual(self.client.post('/api/account/register',json={'username':'aa','password':'short'}).status_code,400)
        self.assertEqual(self.register().status_code,200)
        other=self.app.test_client()
        self.assertEqual(self.register(other,'astaknight').status_code,409)
        self.assertEqual(other.post('/api/account/login',json={'username':'AstaKnight','password':'wrong password'}).status_code,401)
        self.assertEqual(self.register(other,'YunoKnight').status_code,200)
        self.assertEqual(other.get('/api/progress').json['user']['username'],'YunoKnight')
        self.assertEqual(self.client.get('/api/progress').json['user']['username'],'AstaKnight')
        self.store.conflict=True
        response=self.client.post('/api/hint',json={'chapter_id':1,'hint_index':1})
        self.assertEqual(response.status_code,409)
        self.store.conflict=False; self.store.limited=True
        self.assertEqual(other.post('/api/account/login',json={'username':'AstaKnight','password':'a long unique test passphrase'}).status_code,429)
        self.assertEqual(other.post('/api/account/logout',json={},headers={'Origin':'https://evil.example'}).status_code,403)
