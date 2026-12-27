"""Generate pretranslated packs once with Google Cloud Translation Basic v2."""
from pathlib import Path
import html, json, os, re, sys, urllib.request, urllib.error
root = Path(__file__).resolve().parent
source = (root.parent/'public/js/translations.js').read_text('utf8')
phrases = list(dict.fromkeys(row[0].strip() for row in json.loads(source.split('=',1)[1].strip()[:-1]) if row[0].strip()))
phrases.append('Выберите маршрут из каталога')
base = 'https://translation.googleapis.com/language/translate/v2'
def api(path, payload=None):
    headers = {'X-Goog-Api-Key':os.environ['GOOGLE_TRANSLATE_KEY'],'Content-Type':'application/json'}
    request = urllib.request.Request(base+path, data=json.dumps(payload,ensure_ascii=False).encode() if payload else None,headers=headers)
    with urllib.request.urlopen(request,timeout=90) as response:
        return json.load(response)['data']

def translate(lang):
    result = {}
    for start in range(0,len(phrases),60):
        batch = phrases[start:start+60]
        values = api('',dict(q=batch,source='ru',target=lang,format='text'))['translations']
        if len(values)!=len(batch):raise ValueError('Incomplete translation')
        for key,item in zip(batch,values):
            value=html.unescape(item['translatedText']).strip()
            if not value or '<' in value or '>' in value:raise ValueError('Invalid text')
            result[key]=value
    return result

if __name__=='__main__':
    if not os.getenv('GOOGLE_TRANSLATE_KEY'):
        sys.exit('Укажите GOOGLE_TRANSLATE_KEY в окружении. Использование API может быть платным.')
    targets={x['language'] for x in api('/languages')['languages']} - {'ru','en','uk','tr'}
    if '--all' not in sys.argv:
        if not sys.argv[1:]:
            print('Языки:',*sorted(targets))
            print('Пример: python world/build.py de fr')
            sys.exit()
        if set(sys.argv[1:])-targets:sys.exit('Неизвестный код языка')
        targets=set(sys.argv[1:])
    pending={}
    for lang in sorted(targets):
        code={'zh-CN':'zh','zh-TW':'zh-Hant','iw':'he','tl':'fil','jw':'jv'}.get(lang,lang)
        if not re.fullmatch(r'[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*',code):continue
        file=root/'packs'/(code+'.json')
        if not file.exists():pending[file]=lang
    print('Новых словарей:',len(pending),'Знаков примерно:',sum(map(len,phrases))*len(pending))
    if pending and input('API может списать деньги. Для запуска введите YES: ')!='YES':sys.exit()
    (root/'packs').mkdir(exist_ok=True)
    for file,lang in pending.items():
        print(lang,flush=True)
        try:
            data=translate(lang)
            temp=file.with_suffix('.tmp')
            temp.write_text(json.dumps(data,ensure_ascii=False,indent=1),'utf8')
            temp.replace(file)
        except urllib.error.HTTPError as err:
            if err.code!=400:raise
            print('API отклонил перевод',lang)
