"""Read only configured chats through Windows accessibility. Never type, click coordinates, or send messages."""
import asyncio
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
        if text and len(text)<50000 and not re.fullmatch(r'(?:(?:昨天|今天|星期.)\s*)?\d{1,2}:\d\d',text):texts.append(text)
    return texts


def candidate(text):
    return bool(re.search(r'实习|招聘|招募|岗位|投递|intern|https?://|\[图片\]|\[链接\]|\.xlsx?',text,re.I))


def history(panel,anchors,verify):
    import uiautomation as ui
    try:scroll=panel.GetScrollPattern()
    except Exception:scroll=None
    original=None
    chunks=[]
    boundary=False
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
            if any(digest(t) in anchors for t in page):boundary=True;break
            if original is None:break
            if scroll.VerticalScrollPercent<=0:boundary=not anchors;break
            scroll.Scroll(ui.ScrollAmount.NoAmount,ui.ScrollAmount.LargeDecrement,0.22)
    finally:
        if original is not None and verify():
            try:scroll.SetScrollPercent(-1,original,0.1)
            except Exception:pass
    if not chunks:return None
    content=list(dict.fromkeys(t for page in reversed(chunks) for t in page))
    return {'texts':[t for t in content if candidate(t)],'anchors':[digest(t) for t in chunks[0][-5:]],'mode':'history' if boundary else 'loaded'}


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


def walk_pages(read_lines, move, anchors, limit=16):
    """Walk only while the dedicated window responds. Match consecutive lines, not a timestamp."""
    latest=[]
    whole=[]
    offsets=0
    boundary=False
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
            if set(marks).intersection(anchors):boundary=True;break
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
        if not groups or y-last>max(14,h*1.3) or re.match(r'^(.{1,18}(证券|基金|银行|科技|资产|资本).{0,15}(实习|招聘)|【[^】]+】)',t):groups.append([])
        groups[-1].append(t);last=y+h
    texts=['\n'.join(g) for g in groups if candidate('\n'.join(g))]
    return {'mode':'ocrAnchor' if boundary else ('ocrPages' if offsets else 'visible'),'texts':texts,'anchors':markers}


def independent_ocr(win,source,anchors,allow_scroll):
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
        body=frame.crop((0,int(height*.09),int(width*.93),int(height*.76)))
        return asyncio.run(recognize(body))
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
    return walk_pages(read,scroll,anchors)


def scan(req):
    import uiautomation as ui
    sources=set(req.get('contacts',[]))-{'','微信','WeChat','Weixin'}
    ctypes.windll.user32.SetProcessDPIAware()
    out={}; windows=client_windows() if sources else []
    for win in windows:
        if not sources-set(out):break
        sessions, messages=panels(win)
        standalone=caption(win.Name)
        if not sessions and standalone in sources and standalone not in out and sum(caption(w.Name)==standalone for w in windows)==1:
            result=None
            if len(messages)==1:
                result=history(messages[0],req.get('anchors',{}).get(standalone,[]),lambda:caption(win.Name)==standalone)
            if not result and req.get('windowOCR'):result=independent_ocr(win,standalone,req.get('anchors',{}).get(standalone,[]),req.get('scrollWindow',False))
            if result:out[standalone]=result
            continue
        if len(sessions)!=1:continue
        rows=sessions[0].GetChildren()
        original=next((row for row in rows if selected(row)),None)
        matches={}
        for row in rows:
            name=session_name(row)
            if name in sources:matches.setdefault(name,[]).append(row)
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
                    page=read_page(panes[0]);result={'mode':'loaded','texts':[t for t in page if candidate(t)],'anchors':[]} if page and matches_chat() else None
                else:
                    result=history(panes[0],req.get('anchors',{}).get(source,[]),lambda: matches_chat() and not active())
                if result:out[source]=result
            except Exception:continue
            finally:
                if switched and not active() and matches_chat():
                    try:original.GetSelectionItemPattern().Select(0.15)
                    except Exception:pass
    return {'state':'offline' if not windows else 'limited' if not out else 'partial' if len(out)<len(sources) else 'read','sources':out}
