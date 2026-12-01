import base64
import hashlib
import json
from pathlib import Path
import unittest

from app import create_app
from app.database import db
from app.models import ChallengeAttempt, Challenge


class TestLab(unittest.TestCase):
    def setUp(self):
        class TestConfig:
            TESTING = True
            SECRET_KEY = 'test-only-session-key'
            SQLALCHEMY_DATABASE_URI = 'sqlite://'
            SQLALCHEMY_TRACK_MODIFICATIONS = False
            ADMIN_PASSCODE = ''
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_player_journey_and_isolation(self):
        for path in ('/', '/intro', '/grimoire', '/archive', '/chapter/1', '/challenge/1', '/healthz'):
            self.assertEqual(self.client.get(path).status_code, 200, path)
        self.assertEqual(self.client.get('/admin').status_code, 404)
        self.assertEqual(self.client.get('/data/challenges.json').status_code, 404)
        self.assertEqual(self.client.get('/api/challenge/2').status_code, 403)
        for route, payload in (('/api/hint', {'chapter_id':2, 'hint_index':1}), ('/api/submit', {'chapter_id':2, 'flag':'x'})):
            self.assertEqual(self.client.post(route, json=payload).status_code, 403)
        with self.app.app_context():
            chal = db.session.get(Challenge, 'chapter-01')
            answer = base64.b64decode(base64.b64decode(chal.ciphertext)).decode()
            hidden_hint = chal.get_hints()[2]
        page = self.client.get('/challenge/1').get_data(as_text=True)
        self.assertNotIn(hidden_hint, page)
        self.assertEqual(self.client.post('/api/hint', json={'chapter_id':1, 'hint_index':1}).status_code, 200)
        result = self.client.post('/api/submit', json={'chapter_id':1, 'flag':answer}).get_json()
        self.assertTrue(result['is_correct'])
        self.assertEqual(self.client.get('/api/challenge/2').status_code, 200)
        self.assertEqual(self.app.test_client().get('/api/challenge/2').status_code, 403)
        with self.app.app_context():
            self.assertEqual(ChallengeAttempt.query.first().submitted_flag, '[redacted]')
        self.client.post('/api/reset', json={})
        progress = self.client.get('/api/progress').get_json()
        self.assertEqual(progress['stats']['spells_count'], 0)
        self.assertEqual(progress['stats']['solved_count'], 0)
        self.assertEqual(self.client.get('/api/challenge/2').status_code, 403)

    def test_bad_inputs_and_cross_site(self):
        for payload in ([], None, {'chapter_id':'bad','flag':'x'}, {'chapter_id':1,'flag':{}}, {'chapter_id':True,'flag':'x'}):
            response = self.client.post('/api/submit', data=json.dumps(payload), content_type='application/json')
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.post('/api/reset').status_code, 415)
        self.assertEqual(self.client.post('/api/reset', json={}, headers={'Origin':'https://elsewhere.example'}).status_code, 403)

    def test_all_chapters_progress(self):
        # Exercise unlock, score and final victory independently of puzzle solutions.
        for chapter in range(1, 13):
            self.assertEqual(self.client.get(f'/chapter/{chapter}').status_code, 200)
            self.assertEqual(self.client.get(f'/challenge/{chapter}').status_code, 200)
            with self.app.app_context():
                chal = Challenge.query.filter_by(chapter_id=chapter).first()
                chal.flag_hash = hashlib.sha256(b'test-solution').hexdigest()
                db.session.commit()
            result = self.client.post('/api/submit', json={'chapter_id':chapter, 'flag':'test-solution'}).get_json()
            self.assertTrue(result['is_correct'])
            self.assertEqual(result['is_final_victory'], chapter == 12)
        self.assertEqual(self.client.get('/api/progress').get_json()['stats']['solved_count'], 12)


if __name__ == '__main__':
    unittest.main()
