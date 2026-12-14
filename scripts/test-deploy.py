import importlib.util,io,json,pathlib,tarfile,tempfile,unittest
spec=importlib.util.spec_from_file_location('deploy',pathlib.Path(__file__).with_name('deploy-face-signal.py'))
d=importlib.util.module_from_spec(spec);spec.loader.exec_module(d)
SHA='a'*40
def artifact(extra=None,bad_revision=False):
    data=io.BytesIO()
    with tarfile.open(fileobj=data,mode='w:gz') as archive:
        for name in sorted(d.ALLOWED):
            body=json.dumps({'app':'face-signal-lab','revision':'b'*40 if bad_revision else SHA}).encode() if name=='revision.json' else b'test'
            member=tarfile.TarInfo(name);member.size=len(body);archive.addfile(member,io.BytesIO(body))
        if extra:
            member=tarfile.TarInfo(extra);member.type=tarfile.SYMTYPE;member.linkname='/etc/passwd';archive.addfile(member)
    data.seek(0);return data
class DeploymentTests(unittest.TestCase):
    def test_atomic_release_and_failed_upload_preserve_current(self):
        with tempfile.TemporaryDirectory() as directory:
            root=pathlib.Path(directory);d.deploy(artifact(),SHA,root);old=(root/'current').resolve()
            for payload in [artifact('../escape'),artifact('app.mjs'),artifact(bad_revision=True)]:
                with self.assertRaises(ValueError): d.deploy(payload,SHA,root)
                self.assertEqual((root/'current').resolve(),old)
            d.deploy(artifact(),SHA,root)
            self.assertEqual((root/'previous').resolve(),old)
            self.assertEqual(len(list((root/'releases').iterdir())),2)
    def test_command_is_only_a_commit_sha(self):
        with tempfile.TemporaryDirectory() as directory:
            for command in ['master','a'*40+';id','../escape','']:
                with self.assertRaises(ValueError): d.deploy(artifact(),command,pathlib.Path(directory))
if __name__=='__main__': unittest.main()
