"""Optional WSGI adapter for PythonAnywhere's trusted X-Real-IP header."""
from . import ROOT, guest, shortcut_style, pack

def localize(application):
    def wrapped(env, start_response):
        path = env.get('PATH_INFO','')
        if env.get('REQUEST_METHOD')!='GET':
            return application(env,start_response)
        if path.startswith('/wf-local/'):
            kind = 'application/javascript'
            if path=='/wf-local/guest.js':
                data=(ROOT.parent/'public/js/guest-language.js').read_bytes()
            elif path in ('/wf-local/button.css','/wf-local/languages.css'):
                data=(ROOT/path.split('/')[-1]).read_bytes()
                kind='text/css'
            elif path.startswith('/wf-local/pack/'):
                data=(pack(path[len('/wf-local/pack/'):]) or '').encode()
            else:
                data=b''
            start_response('200 OK' if data else '404 Not Found',[
                ('Content-Type',kind+'; charset=utf-8'),('Content-Length',str(len(data))),
                ('Cache-Control','private, no-cache'),('X-Content-Type-Options','nosniff')])
            return [data]
        if path not in ('/','/index.html'):
            return application(env,start_response)
        # Buffer only the small homepage, preserving cookies, security headers and redirects.
        env=env.copy()
        env['HTTP_ACCEPT_ENCODING']='identity'
        env.pop('HTTP_IF_NONE_MATCH',None)
        env.pop('HTTP_IF_MODIFIED_SINCE',None)
        response, parts = {}, []
        def capture(status, headers, exc_info=None):
            response.update(status=status,headers=headers)
            return parts.append
        result=application(env,capture)
        try:
            parts.extend(result)
        finally:
            if hasattr(result,'close'):result.close()
        status, headers=response['status'],response['headers']
        info={k.lower():v for k,v in headers}
        data=b''.join(parts)
        if status.startswith('200 ') and 'text/html' in info.get('content-type','') and not info.get('content-encoding'):
            html=data.decode('utf-8')
            if 'admin-link' in html or 'id="adminLogout"' in html:
                html=shortcut_style(html)
            elif 'id="languageSelect"' in html:
                html=guest(html,env.get('HTTP_X_REAL_IP') or env.get('HTTP_X_FORWARDED_FOR','').split(',')[-1].strip() or env.get('REMOTE_ADDR',''))
            data=html.encode('utf-8')
            headers=[(k,v) for k,v in headers if k.lower() not in ('content-length','etag','last-modified','cache-control')]
            headers.extend([('Content-Length',str(len(data))),('Cache-Control','private, no-store')])
        start_response(status,headers)
        return [data]
    return wrapped
