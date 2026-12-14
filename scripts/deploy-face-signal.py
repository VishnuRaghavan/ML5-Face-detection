#!/usr/bin/env python3
"""Forced SSH command: accepts a commit SHA and a bounded static tar on stdin."""
import os,sys,re,tarfile,json,tempfile,pathlib,shutil,fcntl
ROOT=pathlib.Path.home()/'face-signal'
ALLOWED={'index.html','style.css','app.mjs','core.mjs','capture.mjs','model.mjs','mesh.mjs','topology.mjs','canonical-face.mjs','THIRD-PARTY-LICENSES.txt','vendor/ml5.min.js','revision.json'}
def deploy(stream,revision,root):
    if not re.fullmatch('[a-f0-9]{40}',revision): raise ValueError('Invalid revision')
    root.mkdir(parents=True,exist_ok=True)
    releases=root/'releases';releases.mkdir(exist_ok=True)
    stage=pathlib.Path(tempfile.mkdtemp(prefix=revision+'-',dir=releases))
    try:
        seen=set();total=0
        with tarfile.open(fileobj=stream,mode='r|gz') as archive:
            for member in archive:
                name=member.name
                while name.startswith('./'): name=name[2:]
                if member.isdir() and name in ('','.','vendor'): continue
                if name not in ALLOWED or name in seen or not member.isfile(): raise ValueError('Unexpected archive entry')
                total+=member.size
                if total>20_000_000 or member.size>10_000_000: raise ValueError('Artifact too large')
                seen.add(name);dest=stage/name;dest.parent.mkdir(parents=True,exist_ok=True)
                with archive.extractfile(member) as source,dest.open('wb') as target: shutil.copyfileobj(source,target)
        if seen!=ALLOWED: raise ValueError('Incomplete artifact')
        data=json.loads((stage/'revision.json').read_text())
        if data!={'app':'face-signal-lab','revision':revision}: raise ValueError('Revision mismatch')
        current=root/'current'
        if current.is_symlink():
            old=root/'previous.next';old.unlink(missing_ok=True);old.symlink_to(os.readlink(current));os.replace(old,root/'previous')
        pending=root/'current.next';pending.unlink(missing_ok=True);pending.symlink_to(stage);os.replace(pending,current)
        print('Activated Face Signal Lab '+revision)
    except BaseException:
        shutil.rmtree(stage);raise
if __name__=='__main__':
    ROOT.mkdir(parents=True,exist_ok=True)
    with (ROOT/'deploy.lock').open('w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        deploy(sys.stdin.buffer,os.environ.get('SSH_ORIGINAL_COMMAND',''),ROOT)
