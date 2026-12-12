"""Local helpers for InternCube. JSON over stdio, no background service of its own."""
import json
import sys
import os
from pathlib import Path


def client_windows():
    import uiautomation as ui
    # Only read structure under the actual desktop Weixin process.
    import ctypes
    from ctypes import wintypes as w
    task = ctypes.WinDLL('kernel32', use_last_error=True)
    task.OpenProcess.restype = w.HANDLE
    task.QueryFullProcessImageNameW.argtypes = [w.HANDLE,w.DWORD,w.LPWSTR,ctypes.POINTER(w.DWORD)]
    task.CloseHandle.argtypes = [w.HANDLE]
    def is_client(pid):
        handle = task.OpenProcess(0x1000,False,pid)
        if not handle: return False
        try:
            buf = ctypes.create_unicode_buffer(4096)
            size = w.DWORD(len(buf))
            return (task.QueryFullProcessImageNameW(handle,0,buf,ctypes.byref(size)) and
                    Path(buf.value).name.lower() in ('weixin.exe','wechat.exe'))
        finally:
            task.CloseHandle(handle)
    result=[]
    for win in ui.GetRootControl().GetChildren():
        try:
            if is_client(win.ProcessId) and win.NativeWindowHandle:
                result.append(win)
        except Exception:
            continue
    return result


def structure(win, depth=16):
    """Do not descend into conversations or their messages during discovery."""
    stack=[(win,0)]
    for _ in range(900):
        if not stack: break
        el, level=stack.pop()
        typ=el.ControlTypeName
        yield el, typ, level
        if typ not in ('ListControl','ListItemControl','EditControl','TextControl','DocumentControl','TreeControl','DataGridControl') and level<depth:
            stack.extend((child,level+1) for child in reversed(el.GetChildren()))


def window_choices():
    from reader import caption
    import ctypes
    result = {}
    for win in client_windows():
        title = caption(win.Name)
        if not title or title in ('微信', 'WeChat', 'Weixin') or len(title) > 200:
            continue
        if title in result:
            result[title]['duplicate'] = True
            continue
        result[title] = {'name': title, 'minimized': bool(ctypes.windll.user32.IsIconic(win.NativeWindowHandle))}
    return list(result.values())


def probe():
    from winrt.windows.media.ocr import OcrEngine
    import openpyxl, xlrd
    wins=client_windows()
    result={'ocr':any(x.language_tag.startswith('zh') for x in OcrEngine.available_recognizer_languages), 'excel':True,'windows':[]}
    for win in wins:
        r=win.BoundingRectangle
        info={'size':[r.width(),r.height()],'class':win.ClassName, 'elements':0, 'lists':[], 'types':{}}
        for el,typ,level in structure(win):
            if level<3: info.setdefault('containers',[]).append((typ,el.ClassName))
            info['elements']+=1
            info['types'][typ]=info['types'].get(typ,0)+1
            if typ=='ListControl':
                label=el.Name
                info['lists'].append({'class':el.ClassName,'name':label if label in ('会话','会话列表','消息','消息列表','Chats','Messages','聊天') else 'other'})
        result['windows'].append(info)
    return result


def main(request):
    if request['op']=='probe':return probe()
    if request['op']=='choices':return {'choices':window_choices()}
    if request['op']=='scan':
        from reader import scan
        return scan(request)
    if request['op']=='extract':
        from attachments import extract
        return extract(request)
    raise ValueError('unknown operation')


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    try:
        data=main(json.loads(sys.stdin.buffer.read().decode('utf-8-sig')))
    except Exception as ex:
        data={'error':type(ex).__name__}
    print(json.dumps(data,ensure_ascii=True))
