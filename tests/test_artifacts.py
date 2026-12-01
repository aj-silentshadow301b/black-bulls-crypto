"""Validate puzzle solvability without publishing plaintext solutions."""
import base64
import codecs
import hashlib
import json
from pathlib import Path
import string
import unittest
from Crypto.Cipher import AES
from Crypto.Util.Padding import unpad


def xor(data, key):
    return bytes(c ^ key[i % len(key)] for i, c in enumerate(data))


class TestArtifacts(unittest.TestCase):
    def test_artifacts_match_validation_hashes(self):
        challenges = json.loads((Path(__file__).resolve().parents[1] / 'data/challenges.json').read_text())
        for c in challenges:
            with self.subTest(chapter=c['chapter_id']):
                n, text, public = c['chapter_id'], c['ciphertext'], c['public_data']
                if n == 1:
                    answer = base64.b64decode(base64.b64decode(text))
                elif n == 2:
                    answer = ''.join(chr((ord(a) - ord('A' if a.isupper() else 'a') - 4) % 26 + ord('A' if a.isupper() else 'a')) if a.isalpha() else a for a in text).encode()
                elif n == 3:
                    key, output, index = 'LIMIT', [], 0
                    for a in text:
                        if a.isalpha():
                            offset = ord('A' if a.isupper() else 'a')
                            output.append(chr((ord(a) - offset - (ord(key[index % len(key)]) - 65)) % 26 + offset))
                            index += 1
                        else:
                            output.append(a)
                    answer = ''.join(output).encode()
                elif n == 4:
                    answer = xor(bytes.fromhex(text), b'ROYAL')
                elif n == 5:
                    fragments = json.loads(text)
                    answer = base64.b64decode(fragments['finral_portal']) + bytes.fromhex(fragments['magna_fire']) + codecs.decode(fragments['luck_lightning'], 'rot_13').encode()
                elif n == 6:
                    source = 'qwertyuiopasdfghjklzxcvbnm'
                    mapping = str.maketrans(source + source.upper(), string.ascii_lowercase + string.ascii_uppercase)
                    answer = text.translate(mapping).encode()
                elif n == 7:
                    answer = bytes(pow(value, pow(public['e'], -1, 60 * 52), public['N']) for value in json.loads(text))
                elif n == 8:
                    answer = unpad(AES.new(b'anti_magic_liebe', AES.MODE_CBC, bytes.fromhex(public['iv_hex'])).decrypt(bytes.fromhex(text)), 16)
                elif n == 9:
                    parts = [value.split(': ', 1)[1] for value in public['wordlist_hints']]
                    hashes = json.loads(text)
                    for part, algo, field in zip(parts, ('md5','sha1','sha256'), ('dante_md5','vanica_sha1','zenon_sha256')):
                        self.assertTrue(hashlib.new(algo, part.encode()).hexdigest() == hashes[field], 'Hash fragment mismatch')
                    answer = ''.join(parts).encode()
                elif n == 10:
                    answer = bytes((value - 13) // 7 for value in json.loads(text))
                elif n == 11:
                    answer = base64.b64decode(xor(bytes.fromhex(text), b'TIME'))
                elif n == 12:
                    key = '_'.join(value.split("'", 2)[1] for value in public['required_master_keys']).encode()
                    answer = xor(base64.b64decode(text), key)
                self.assertTrue(hashlib.sha256(answer).hexdigest() == c['flag_hash'], 'Artifact does not match validation hash')
