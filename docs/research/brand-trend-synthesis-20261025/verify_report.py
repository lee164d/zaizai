"""Check portable report integrity and, when available, its original local source hashes."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
audit = json.loads((HERE / 'repeated-observations-audit.json').read_text(encoding='utf-8'))
manifest = json.loads((HERE / 'source-manifest.json').read_text(encoding='utf-8'))
subprocess.run([sys.executable, str(HERE / 'render_timelines.py'), '--check'], check=True)
total = 0
complete_posts = 0
for case in audit['cases']:
    observations = case['observations']
    assert len(observations) == case['independentLoggedReadings']
    assert [o['observedAt'] for o in observations] == sorted(o['observedAt'] for o in observations)
    complete = [o for o in observations if o['scope'] == 'post detail' and all(o['counts'][k] is not None for k in ['likes','saves','comments'])]
    assert len(complete) == case['completeDetailCountReadings']
    if len(complete) >= 2:
        complete_posts += 1
        expected = {k: complete[-1]['counts'][k] - complete[0]['counts'][k] for k in ['likes','saves','comments']}
        assert expected == case['firstToLastCompleteDetailDifference']
    total += len(observations)
assert complete_posts == audit['summary']['postsWithAtLeastTwoCompleteDetailReads']
links = []
for name in ['README.md', 'EVIDENCE.md', 'TIMELINES.md']:
    text = (HERE / name).read_text(encoding='utf-8')
    for href in re.findall(r'\]\(([^)]+)\)', text):
        parsed = urlparse(href)
        if parsed.scheme:
            assert parsed.scheme == 'https', (name, href)
            assert not parsed.query, ('Unexpected URL parameters', href)
        else:
            assert (HERE / href.split('#')[0]).is_file(), (name, href)
        links.append(href)
    assert 'xsec_token' not in text
assert manifest['sourceFileCount'] == len(manifest['sources'])
available = 0
for entry in manifest['sources']:
    path = ROOT / entry['path']
    if path.is_file():
        assert hashlib.sha256(path.read_bytes()).hexdigest() == entry['sha256'], entry['path']
        available += 1
out = {
    'status': 'passed',
    'auditPosts': len(audit['cases']),
    'auditReadings': total,
    'postsWithRepeatedCompleteDetails': complete_posts,
    'markdownLinksStructurallyChecked': len(links),
    'localSourceHashesMatched': available,
    'indexedSourceFiles': len(manifest['sources']),
    'linkBoundary': 'Checks canonical URL structure and local report targets; does not claim refreshed social-site availability or counts.',
    'sourceBoundary': 'Full source files remain in the local research archive; published audit is a bounded derivative with exact paths and pointers.',
}
(HERE / 'validation.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(out, ensure_ascii=False))
