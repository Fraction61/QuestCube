"""Read only configured chats through Windows accessibility. Never type, click coordinates, or send messages."""
import asyncio
from datetime import date, timedelta
import ctypes
import hashlib
import re
import time
from ctypes import wintypes as w

from worker import client_windows, structure

SESSION_LISTS = ('会话', '会话列表', '聊天', 'Chats', 'Chat list')
MESSAGE_LISTS = ('消息', '消息列表', 'Messages', 'Message list')


def digest(text):
    return hashlib.sha256(text.strip().encode('utf-8')).hexdigest()[:32]


def caption(s):
    return re.sub(r'\s*[(（]\d+[)）]\s*$', '', s.strip()).strip()


def panels(window):
    sessions, messages = [], []
    for el,kind,_ in structure(window):
        if kind != 'ListControl':continue
        if el.Name in SESSION_LISTS:sessions.append(el)
        if el.Name in MESSAGE_LISTS:messages.append(el)
    return sessions, messages


def selected(el):
    try:return el.GetSelectionItemPattern().IsSelected
    except Exception:return False


def session_name(el):
    return caption((el.Name or '').split('\n')[0])


def read_page(panel):
    texts=[]
    for el in panel.GetChildren():
        if el.ControlTypeName not in ('ListItemControl','GroupControl','TextControl','CustomControl'):continue
        text=el.Name.strip()
        if not text:
            text='\n'.join(x.Name.strip() for x in el.GetChildren() if x.ControlTypeName in ('TextControl','HyperlinkControl') and x.Name.strip())
        if text and len(text)<50000:texts.append(text)
    return texts


def candidate(text):
    return bool(re.search(r'实习|招聘|招募|岗位|投递|intern|https?://|\[图片\]|\[链接\]|\.xlsx?',text,re.I))


def separator(text, today):
    # Match a standalone Weixin divider only, never a date inside a job description.
    value = text.strip().replace('：', ':')
    value = re.sub(r'(?<!\d)(\d)[ \t]+(?=\d(?:[ \t]*[:年月日]|$))', r'\1', value)
    value = re.sub(r'[ \t]*:[ \t]*', ':', value)
    clock = re.search(r'(?:上午|下午|中午|晚上|凌晨)?(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$', value)
    if clock:
        value = value[:clock.start()]
        if not value: return today
    value = re.sub(r'[ \t]+', '', value)
    if value in ('今天', '昨天', '前天'):
        return today - timedelta(days=('今天', '昨天', '前天').index(value))
    weekday = re.fullmatch(r'(?:星期|周)([一二三四五六日天])', value)
    if weekday:
        idx = '一二三四五六日'.index(weekday[1].replace('天', '日'))
        return today - timedelta(days=(today.weekday() - idx) % 7)
    match = re.fullmatch(r'(?:(\d{4})[年./-])?(\d{1,2})[月./-](\d{1,2})日?(?:(?:周|星期)[一二三四五六日天])?', value)
    if not match or not (clock or match[1] or '月' in value): return None
    year, month, day = match.groups()
    try:
        stamp = date(int(year or today.year), int(month), int(day))
        if not year and stamp > today: stamp = stamp.replace(year=today.year-1)
        return stamp
    except ValueError:
        return None


def past_limit(lines, bounds):
    today, start = bounds
    return any(stamp and stamp < start for stamp in (separator(t, today) for t in lines))


def messages(lines, bounds):
    today, start = bounds
    current = None
    result = []
    for text in lines:
        stamp = separator(text, today)
        if stamp:
            current = stamp
        elif candidate(text) and (current is None or start <= current <= today):
            result.append({'text': text, 'messageDate': current.isoformat() if current else ''})
    return result


def history(panel,anchors,verify,bounds):
    import uiautomation as ui
    try:scroll=panel.GetScrollPattern()
    except Exception:scroll=None
    original=None
    chunks=[]
    cutoff=False
    boundary=False
    anchored=False
    try:
        if scroll and scroll.VerticallyScrollable:
            original=scroll.VerticalScrollPercent
            if original<99.9:scroll.SetScrollPercent(-1,100,0.24)
        for _ in range(30):
            if not verify():return None
            page=read_page(panel)
            if not verify():return None
            if not page or chunks and chunks[-1]==page:break
            chunks.append(page)
            if past_limit(page, bounds):cutoff=True;break
            anchored = anchored or any(digest(t) in anchors for t in page)
            if anchored and any(separator(t,bounds[0]) for t in page):
                boundary=True
                break
            if original is None:break
            if scroll.VerticalScrollPercent<=0:boundary=not anchors;break
            scroll.Scroll(ui.ScrollAmount.NoAmount,ui.ScrollAmount.LargeDecrement,0.22)
    finally:
        if original is not None and verify():
            try:scroll.SetScrollPercent(-1,original,0.1)
            except Exception:pass
    if not chunks:return None
    content=[]
    for page in reversed(chunks):
        overlap=next((n for n in range(min(len(content),len(page)),0,-1) if content[-n:]==page[:n]),0)
        content.extend(page[overlap:])
    marks=[digest(t) for t in chunks[0] if not separator(t,bounds[0])][-5:]
    return {'messages':messages(content,bounds),'anchors':marks,'mode':'cutoff' if cutoff else 'history' if boundary else 'loaded'}


def window_image(hwnd):
    # PrintWindow asks only a matched independent Weixin chat for its client area.
    from PIL import Image
    user=ctypes.WinDLL('user32'); gdi=ctypes.WinDLL('gdi32')
    h=w.HANDLE
    user.GetDC.restype=h;user.GetDC.argtypes=[h]
    user.PrintWindow.argtypes=[h,h,w.UINT];user.ReleaseDC.argtypes=[h,h]
    gdi.CreateCompatibleDC.restype=h;gdi.CreateCompatibleDC.argtypes=[h]
    gdi.CreateCompatibleBitmap.restype=h;gdi.CreateCompatibleBitmap.argtypes=[h,ctypes.c_int,ctypes.c_int]
    gdi.SelectObject.restype=h;gdi.SelectObject.argtypes=[h,h]
    gdi.DeleteObject.argtypes=[h];gdi.DeleteDC.argtypes=[h];gdi.GetBitmapBits.argtypes=[h,w.LONG,w.LPVOID]
    rect=w.RECT(); user.GetClientRect(hwnd,ctypes.byref(rect))
    width,height=rect.right,rect.bottom
    if user.IsIconic(hwnd) or width<300 or height<280 or width*height>12000000:return None
    dc=user.GetDC(hwnd);mem=gdi.CreateCompatibleDC(dc);bitmap=gdi.CreateCompatibleBitmap(dc,width,height)
    previous=gdi.SelectObject(mem,bitmap)
    try:
        if not user.PrintWindow(hwnd,mem,3):return None
        size=width*height*4; pixels=ctypes.create_string_buffer(size)
        if gdi.GetBitmapBits(bitmap,size,pixels)!=size:return None
        return Image.frombytes('RGB',(width,height),pixels.raw,'raw','BGRX',0,1)
    finally:
        gdi.SelectObject(mem,previous);gdi.DeleteObject(bitmap);gdi.DeleteDC(mem);user.ReleaseDC(hwnd,dc)


def walk_pages(read_lines, move, anchors, bounds, limit=16):
    """Walk only while the dedicated window responds. Match consecutive lines, not a timestamp."""
    latest=[]
    cutoff=False
    whole=[]
    offsets=0
    boundary=False
    anchored=False
    try:
        for index in range(limit):
            lines=read_lines()
            if not lines:break
            if index==0:latest=lines
            texts=[ln[3] for ln in lines]
            marks=[digest(a+'\n'+b) for a,b in zip(texts,texts[1:]) if len(a+b)>12]
            old=[ln[3] for ln in whole]
            overlap=next((i for i in range(min(len(old),len(texts)),0,-1) if texts[-i:]==old[:i]),0)
            if overlap==len(texts):break
            whole=lines[:len(lines)-overlap]+whole
            if past_limit(texts,bounds):cutoff=True;break
            anchored = anchored or bool(set(marks).intersection(anchors))
            # A divider below an undated job cannot supply its date. Continue one page
            # farther until the first candidate also has a preceding divider.
            first_job = next((i for i,t in enumerate(texts) if candidate(t)), len(texts))
            if anchored and any(separator(t,bounds[0]) for t in texts[:first_job]):
                boundary=True
                break
            if index==limit-1 or not move(1):break
            offsets+=1
    finally:
        for _ in range(offsets):
            if not move(-1):break
    if not whole:return None
    labels=[ln[3] for ln in latest]
    markers=[digest(a+'\n'+b) for a,b in zip(labels,labels[1:]) if len(a+b)>12][-6:]
    groups=[];last=0
    for x,y,h,t in whole:
        if separator(t, bounds[0]):
            groups.append([t])
            last = -1000
            continue
        if not groups or y-last>max(14,h*1.3) or re.match(r'^(.{1,18}(证券|基金|银行|科技|资产|资本).{0,15}(实习|招聘)|【[^】]+】)',t):groups.append([])
        groups[-1].append(t);last=y+h
    records=messages(('\n'.join(g) for g in groups),bounds)
    cards=sum(bool(re.search(r'\.(?:xlsx?|csv|pdf|pptx?|docx?)\b', t, re.I)) for t in labels)
    return {'mode':'cutoff' if cutoff else 'ocrAnchor' if boundary else ('ocrPages' if offsets else 'visible'),'messages':records,'anchors':markers,'cards':cards}


def independent_ocr(win,source,anchors,allow_scroll,bounds):
    from attachments import recognize
    user=ctypes.windll.user32
    hwnd=win.NativeWindowHandle
    def allowed():
        return caption(win.Name)==source and source not in ('微信','WeChat','Weixin') and not user.IsIconic(hwnd)
    def read():
        if not allowed():return []
        frame=window_image(hwnd)
        if frame is None or not allowed():return []
        width,height=frame.size
        body=frame.crop((0,int(height*.09),int(width*.98),int(height*.76)))
        # Small grey date dividers often lose digits at native resolution.
        scale = 2 if body.width <= 1500 and body.height <= 1500 else 1
        if scale > 1:
            body=body.resize((body.width*scale,body.height*scale))
        lines=asyncio.run(recognize(body))
        if not allowed():return []
        return sorted(((x//scale,y//scale,h//scale,t) for x,y,h,t in lines), key=lambda line:line[1])
    def scroll(direction):
        if not allow_scroll or not allowed() or user.GetForegroundWindow()==hwnd:return False
        rect=w.RECT();user.GetClientRect(hwnd,ctypes.byref(rect))
        pt=w.POINT(rect.right//2,rect.bottom//2)
        user.ClientToScreen(hwnd,ctypes.byref(pt))
        coords=(pt.x&65535)|((pt.y&65535)<<16)
        # A wheel event goes only to the matched chat window, without moving the cursor.
        if not user.PostMessageW(hwnd,0x020A,(direction*240&65535)<<16,coords):return False
        time.sleep(0.22 if direction>0 else 0.085)
        return True
    return walk_pages(read,scroll,anchors,bounds)


def scan(req):
    import uiautomation as ui
    bounds=(date.fromisoformat(req['range']['end']), date.fromisoformat(req['range']['start']))
    contacts=set(req.get('contacts',[]))
    accounts=set(req.get('accounts',[])) - contacts
    sources=(contacts | accounts)-{'','微信','WeChat','Weixin'}
    ctypes.windll.user32.SetProcessDPIAware()
    out={}; windows=client_windows() if sources else []
    issues={source: 'missing' for source in sources}
    titles=[caption(w.Name) for w in windows]
    for win in windows:
        if not sources-set(out):break
        sessions, message_panels=panels(win)
        standalone=caption(win.Name)
        if not sessions and standalone in sources and standalone not in out:
            if titles.count(standalone) != 1:
                issues[standalone]='duplicate'
                continue
            issues[standalone]='unreadable'
            result=None
            if len(message_panels)==1:
                result=history(message_panels[0],req.get('anchors',{}).get(standalone,[]),lambda:caption(win.Name)==standalone,bounds)
            if not result:
                if not req.get('windowOCR'):
                    issues[standalone]='disabled'
                elif ctypes.windll.user32.IsIconic(win.NativeWindowHandle):
                    issues[standalone]='minimized'
                else:
                    try:
                        result=independent_ocr(win,standalone,req.get('anchors',{}).get(standalone,[]),req.get('scrollWindow',False),bounds)
                    except Exception:
                        issues[standalone]='failed'
            if result:out[standalone]=result
            continue
        if len(sessions)!=1:continue
        rows=sessions[0].GetChildren()
        original=next((row for row in rows if selected(row)),None)
        matches={}
        for row in rows:
            name=session_name(row)
            if name in contacts and name in sources:matches.setdefault(name,[]).append(row)
        for source,items in matches.items():
            if source in out or len(items)!=1:continue
            item=items[0]
            def matches_chat():return selected(item) and session_name(item)==source
            def active():return ctypes.windll.user32.GetForegroundWindow()==win.NativeWindowHandle
            switched=False
            try:
                if not matches_chat():
                    if active() or not original or not req.get('switchChats'):continue
                    item.GetSelectionItemPattern().Select(0.5)
                    switched=True
                if not matches_chat():continue
                _,panes=panels(win)
                if len(panes)!=1:continue
                if switched and not any(typ in ('TextControl','ButtonControl','GroupControl') and caption(el.Name)==source for el,typ,_ in structure(win)):continue
                if active():
                    page=read_page(panes[0]);result={'mode':'loaded','messages':messages(page,bounds),'anchors':[]} if page and matches_chat() else None
                else:
                    result=history(panes[0],req.get('anchors',{}).get(source,[]),lambda: matches_chat() and not active(),bounds)
                if result:out[source]=result
            except Exception:continue
            finally:
                if switched and not active() and matches_chat():
                    try:original.GetSelectionItemPattern().Select(0.15)
                    except Exception:pass
    return {'state':'offline' if not windows else 'limited' if not out else 'partial' if contacts-set(out) else 'read',
            'sources':out, 'issues':{k:v for k,v in issues.items() if k not in out}}
