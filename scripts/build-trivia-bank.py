"""Generate the static, versioned LittleZBC question bank; no network or runtime AI.
Original questions based on the referenced passages in the 66-book KJV canon.
Keep the bank-v1 order immutable after release so historical results stay valid.
"""
import json,random,hashlib
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parent.parent
expected={'Old Testament':150,'New Testament':150,'Jesus':100,'People and relationships':100,'Miracles and parables':75,'History and geography':75,'Family':50,'Challenge':50}
rng=random.Random(20261222)
bank=[]; category=''; prompts=set()
for line in (root/'scripts/trivia-facts.txt').read_text(encoding='utf8').splitlines():
    if line.startswith('['):category=line.strip('[]');continue
    if not line or line.startswith('#'):continue
    ref,question,answer,*wrong=line.split('|')
    options=[answer,*wrong]
    assert len(options)==4 and len({x.casefold().strip() for x in options})==4,question
    assert len(question)<=180 and all(0<len(s)<=100 for s in options) and len(ref)<=120,question
    norm=' '.join(question.casefold().split())
    assert norm not in prompts,question
    prompts.add(norm)
    rng.shuffle(options)
    bank.append(dict(id=hashlib.sha256((ref+'|'+question).encode()).hexdigest()[:16],category=category,question=question,options=options,correct=options.index(answer),reference=ref))
assert Counter(q['category'] for q in bank)==expected
assert len({q['id'] for q in bank})==750
rng.shuffle(bank)
(root/'public/data/bible-trivia-v1.json').write_text(json.dumps(bank,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('Generated',len(bank),'questions with',len(prompts),'unique prompts')
