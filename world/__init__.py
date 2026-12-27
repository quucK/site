"""Guest page localization. No external requests during page views."""
from pathlib import Path
from functools import lru_cache
import ipaddress, gzip, json, os, re
ROOT = Path(__file__).resolve().parent
REGIONS = json.loads((ROOT/'regions.json').read_text())
CODE = re.compile(r'[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*')

@lru_cache(2)
def table(version):
    return gzip.decompress((ROOT/f'ip{version}.gz').read_bytes())

def country(address):
    try:
        ip = ipaddress.ip_address(address)
        ip = getattr(ip,'ipv4_mapped',None) or ip
        if not ip.is_global: return ''
        data = table(ip.version)
        target = ip.packed
        size = len(target)
        stride = 2*size+2
        lo, hi = 0, len(data)//stride
        while lo < hi:
            mid = (lo+hi)//2
            i = mid*stride
            if target < data[i:i+size]: hi = mid
            elif target > data[i+size:i+2*size]: lo = mid+1
            else: return data[i+2*size:i+stride].decode('ascii')
    except (ValueError, OSError, EOFError):
        pass
    return ''

BUTTON = '<link rel="stylesheet" href="/wf-local/button.css?v=3">'
CREDIT = '<small><a href="https://db-ip.com" rel="noreferrer">IP Geolocation by DB-IP</a></small>'
def shortcut_style(html):
    if 'admin-link' in html and BUTTON not in html:
        return html.replace('</head>',BUTTON+'</head>',1)
    return html

_COPY = {
    "Авиабилеты": "Flights",
    "Автобусы": "Buses",
    "Мои брони": "My bookings",
    "Путешествия без границ": "Travel without borders",
    "Мир ближе,": "The world is",
    "чем вы": "closer than you",
    "думаете.": "think.",
    "Поиск билетов": "Ticket search",
    "Самолёты": "Flights",
    "В одну сторону": "One way",
    "Страна отправления": "Departure country",
    "Страна назначения": "Destination country",
    "Дата поездки": "Travel date",
    "Пассажиры": "Passengers",
    "Найти": "Search",
    "Результаты поиска": "Search results",
    "Сбросить поиск": "Clear search",
    "Популярные направления": "Popular destinations",
    "Выберите маршрут из каталога": "Choose a route from the catalog",
    "Загрузка маршрутов…": "Loading routes…",
    "Мои бронирования": "My bookings",
    "Заявки на поездки": "Travel requests",
    "Заказы": "Orders",
    "Live-поддержка": "Live support",
    "Сообщение": "Message",
    "Напишите сообщение…": "Write a message…",
    "Отправить": "Send"
}


def guest(html, address=None, headers=None):
    html = html.replace(
        '<html lang="ru">',
        '<html lang="en" dir="ltr">',
        1
    )

    html = re.sub(
        r'<select\b[^>]*\bid="languageSelect"[^>]*>.*?</select\s*>',
        '',
        html,
        flags=re.S
    )

    html = html.replace(
        'js/i18n.js?v=wayfar-tr1',
        '/wf-local/guest.js?v=en2'
    )

    for original, english in _COPY.items():
        html = html.replace(original, english)

    css = '<link rel="stylesheet" href="/wf-local/languages.css?v=3">'

    return html.replace('</head>', css + '</head>', 1)


def pack(code):
    if not CODE.fullmatch(code):return None
    path = ROOT/'packs'/(code+'.json')
    if not path.is_file():return None
    return 'globalThis.wayfarPack='+json.dumps(json.loads(path.read_text('utf8')))+';installLocalization();'
