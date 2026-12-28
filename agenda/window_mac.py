"""Ventana propia de la app de Mac, con el motor web del sistema (WebKit). Si este Mac no puede, la Agenda usa el navegador."""
import json
import os
import urllib.request

import AppKit
import objc
import WebKit
from Foundation import NSURL, NSObject, NSProcessInfo, NSRunLoop, NSRunLoopCommonModes, NSTimer, NSURLRequest, NSUserDefaults
from PyObjCTools import AppHelper

from .state import HOME, log
from .update import TEST

try:
    import UserNotifications as UN
except ImportError:
    UN = None

# La página usa los avisos del navegador, que WebKit no da a las apps: aquí los pone el Mac
SHIM = """(() => {
  const say = m => webkit.messageHandlers.agenda.postMessage(m), waiting = [];
  class Notification {
    constructor(title, o = {}){ say({title:String(title), body:String(o.body || "")}); }
    static requestPermission(){ return new Promise(f => { waiting.push(f); say("permiso"); }); }
  }
  Notification.permission = "default"; window.Notification = Notification;
  window.agendaMac = p => { Notification.permission = p; waiting.splice(0).forEach(f => f(p)); };
})()"""
MODERN = "CSS.supports('color', 'light-dark(#fff,#000)')"      # lo mismo que pide web/js/main.js
KEEP = []                              # WebKit y AppKit no guardan a sus delegados


class Agenda(NSObject):
    """Todo lo que la ventana pregunta: navegación, descargas, avisos, menús y cierre."""

    def openAt_(self, url):
        self.url, self.shown, self.said_bye = url, False, False
        conf = WebKit.WKWebViewConfiguration.alloc().init()
        conf.setWebsiteDataStore_(WebKit.WKWebsiteDataStore.defaultDataStore())       # recuerda lo suyo de una vez a otra
        conf.preferences().setJavaScriptCanOpenWindowsAutomatically_(True)
        user = conf.userContentController()
        user.addScriptMessageHandler_name_(self, "agenda")
        user.addUserScript_(WebKit.WKUserScript.alloc().initWithSource_injectionTime_forMainFrameOnly_(SHIM, 0, True))
        screen = AppKit.NSScreen.mainScreen().visibleFrame()
        style = 1 | 2 | 4 | 8          # título, cerrar, minimizar y cambiar de tamaño
        self.win = AppKit.NSWindow.alloc().initWithContentRect_styleMask_backing_defer_(screen, style, 2, False)
        self.win.setReleasedWhenClosed_(False)
        self.win.setTitle_("Agenda")
        self.win.setMinSize_((400, 500))
        if not self.win.setFrameUsingName_("Agenda"):          # la primera vez, la pantalla entera
            self.win.setFrame_display_(screen, False)
        self.win.setFrameAutosaveName_("Agenda")
        self.view = WebKit.WKWebView.alloc().initWithFrame_configuration_(self.win.contentView().bounds(), conf)
        self.view.setNavigationDelegate_(self)
        self.view.setUIDelegate_(self)
        self.view.setPageZoom_(NSUserDefaults.standardUserDefaults().doubleForKey_("zoom") or 1)
        self.view.addObserver_forKeyPath_options_context_(self, "title", 1, 0)
        self.win.setContentView_(self.view)
        self.win.makeFirstResponder_(self.view)
        self.view.loadRequest_(NSURLRequest.requestWithURL_(NSURL.URLWithString_(url)))
        self.performSelector_withObject_afterDelay_("late:", None, 20)

    # ---- la ventana
    def observeValueForKeyPath_ofObject_change_context_(self, _path, _obj, _change, _context):
        self.win.setTitle_(self.view.title() or "Agenda")      # durante un bloque, la cuenta atrás

    def applicationShouldHandleReopen_hasVisibleWindows_(self, app, _visible):
        self.front()
        return True

    def applicationShouldTerminateAfterLastWindowClosed_(self, _app):
        return True

    def applicationWillTerminate_(self, _note):
        if self.said_bye:
            return
        try:
            urllib.request.urlopen(urllib.request.Request(self.url + "api/bye", b"bye"), timeout=2).close()
        except OSError:
            pass                       # ya se había apagado, por ejemplo al actualizarse

    @objc.python_method
    def front(self):
        if self.shown:
            if self.win.isMiniaturized():
                self.win.deminiaturize_(None)
            self.win.makeKeyAndOrderFront_(None)
            AppKit.NSApp.activateIgnoringOtherApps_(True)

    def late_(self, _):
        if not self.shown:
            self.giveUp("la página no termina de cargar")

    @objc.python_method
    def giveUp(self, why):
        """Este Mac no puede enseñarla: se abre en el navegador, como siempre."""
        log(f"sin ventana propia, uso el navegador: {why}")
        self.said_bye = True           # la página sigue abierta, en el navegador
        AppKit.NSWorkspace.sharedWorkspace().openURL_(NSURL.URLWithString_(self.url))
        AppKit.NSApp.terminate_(None)

    # ---- navegación
    def webView_didFinishNavigation_(self, view, _nav):
        def checked(ok, _error):
            if self.shown:
                return
            if not ok:
                self.giveUp("el motor web de este Mac es antiguo")
                return
            self.shown = True
            self.front()
        view.evaluateJavaScript_completionHandler_(MODERN, checked)
        self.permission()

    def webView_didFailProvisionalNavigation_withError_(self, _view, _nav, error):
        if not self.shown:
            self.giveUp(str(error.localizedDescription()))

    def webViewWebContentProcessDidTerminate_(self, view):
        view.reload()

    def webView_decidePolicyForNavigationAction_decisionHandler_(self, _view, action, decide):
        uri = str(action.request().URL().absoluteString())
        if action.shouldPerformDownload():
            decide(2)
        elif uri.startswith((self.url, "about:", "blob:")):
            decide(1)
        else:
            decide(0)
            self.outside(uri)

    def webView_createWebViewWithConfiguration_forNavigationAction_windowFeatures_(self, _view, _conf, action, _features):
        self.outside(str(action.request().URL().absoluteString()))
        return None

    @objc.python_method
    def outside(self, uri):
        """Los enlaces a Obsidian y a otras webs se abren en su programa, no dentro de la Agenda."""
        if uri.startswith(("obsidian:", "https://", "http://", "mailto:")):
            AppKit.NSWorkspace.sharedWorkspace().openURL_(NSURL.URLWithString_(uri))

    # ---- archivos
    def webView_navigationAction_didBecomeDownload_(self, _view, _action, download):
        download.setDelegate_(self)

    def download_decideDestinationUsingResponse_suggestedFilename_completionHandler_(self, _download, _response, name, choose):
        if TEST:
            choose(NSURL.fileURLWithPath_(str(HOME / f"descarga-{name}")))
            return
        panel = AppKit.NSSavePanel.savePanel()
        panel.setNameFieldStringValue_(name)
        if panel.runModal() != 1:
            choose(None)
            return
        path = panel.URL().path()
        if os.path.exists(path):       # el Mac ya ha preguntado si se reemplaza
            os.remove(path)
        choose(panel.URL())

    def webView_runOpenPanelWithParameters_initiatedByFrame_completionHandler_(self, _view, params, _frame, choose):
        panel = AppKit.NSOpenPanel.openPanel()
        panel.setAllowsMultipleSelection_(params.allowsMultipleSelection())
        choose(panel.URLs() if panel.runModal() == 1 else None)

    # ---- avisos
    def userContentController_didReceiveScriptMessage_(self, _user, message):
        body = message.body()
        if body == "permiso":
            self.askPermission()
            return
        if not AppKit.NSApp.isActive():
            AppKit.NSApp.requestUserAttention_(0)              # el icono salta en el Dock hasta que la miras
        if UN:
            note = UN.UNMutableNotificationContent.alloc().init()
            note.setTitle_(body["title"])
            note.setBody_(body["body"])
            ask = UN.UNNotificationRequest.requestWithIdentifier_content_trigger_(NSProcessInfo.processInfo().globallyUniqueString(), note, None)
            UN.UNUserNotificationCenter.currentNotificationCenter().addNotificationRequest_withCompletionHandler_(ask, None)

    @objc.python_method
    def tell(self, state):
        AppHelper.callAfter(self.view.evaluateJavaScript_completionHandler_, f"agendaMac({json.dumps(state)})", None)

    @objc.python_method
    def permission(self):
        if not UN:
            self.tell("denied")
            return
        UN.UNUserNotificationCenter.currentNotificationCenter().getNotificationSettingsWithCompletionHandler_(
            lambda s: self.tell({0: "default", 1: "denied"}.get(s.authorizationStatus(), "granted")))

    @objc.python_method
    def askPermission(self):
        if not UN:
            self.tell("denied")
            return

        def answered(ok, error):
            if error:
                log(f"avisos: {error.localizedDescription()}")
            self.tell("granted" if ok else "denied")
        UN.UNUserNotificationCenter.currentNotificationCenter().requestAuthorizationWithOptions_completionHandler_(4, answered)

    def userNotificationCenter_willPresentNotification_withCompletionHandler_(self, _center, _note, show):
        show(8 | 16)                   # también con la Agenda delante

    def userNotificationCenter_didReceiveNotificationResponse_withCompletionHandler_(self, _center, _response, done):
        AppHelper.callAfter(self.front)
        done()

    # ---- menús
    def reload_(self, _):
        self.view.reload()

    def zoom_(self, item):
        z = {"+": self.view.pageZoom() + 0.1, "-": self.view.pageZoom() - 0.1}.get(item.keyEquivalent(), 1)
        z = round(min(2, max(0.5, z)), 1)
        self.view.setPageZoom_(z)
        NSUserDefaults.standardUserDefaults().setDouble_forKey_(z, "zoom")

    # ---- solo en las pruebas: preguntar a la página desde fuera
    def poll_(self, _timer):
        ask = HOME / "prueba.js"
        if not ask.exists():
            return
        code = ask.read_text(encoding="utf-8")
        ask.unlink()

        def got(value, error):
            tmp = HOME / "prueba.tmp"
            tmp.write_text(json.dumps({"error": str(error)}) if error else f'{{"value": {value or "null"}}}', encoding="utf-8")
            tmp.replace(HOME / "prueba.json")
        self.view.evaluateJavaScript_completionHandler_(f"JSON.stringify([{code}][0])", got)


def menus(me):
    bar = AppKit.NSMenu.alloc().init()
    cmd, shift, ctrl = 1 << 20, 1 << 17, 1 << 18
    for title, items in (
            ("Agenda", [("Acerca de Agenda", "orderFrontStandardAboutPanel:", "", 0), None, ("Ocultar Agenda", "hide:", "h", cmd),
                        ("Mostrar todo", "unhideAllApplications:", "", 0), None, ("Salir de Agenda", "terminate:", "q", cmd)]),
            ("Edición", [("Deshacer", "undo:", "z", cmd), ("Rehacer", "redo:", "z", cmd | shift), None, ("Cortar", "cut:", "x", cmd),
                         ("Copiar", "copy:", "c", cmd), ("Pegar", "paste:", "v", cmd), ("Seleccionar todo", "selectAll:", "a", cmd)]),
            ("Visualización", [("Volver a cargar", "reload:", "r", cmd), None, ("Tamaño normal", "zoom:", "0", cmd), ("Aumentar", "zoom:", "+", cmd),
                               ("Reducir", "zoom:", "-", cmd), None, ("Pantalla completa", "toggleFullScreen:", "f", cmd | ctrl)]),
            ("Ventana", [("Minimizar", "performMiniaturize:", "m", cmd), ("Cerrar", "performClose:", "w", cmd)])):
        menu = AppKit.NSMenu.alloc().initWithTitle_(title)
        for it in items:
            if not it:
                menu.addItem_(AppKit.NSMenuItem.separatorItem())
                continue
            text, action, key, mask = it
            line = menu.addItemWithTitle_action_keyEquivalent_(text, action, key)
            line.setKeyEquivalentModifierMask_(mask)
            if action in ("reload:", "zoom:"):
                line.setTarget_(me)
        top = AppKit.NSMenuItem.alloc().init()
        top.setSubmenu_(menu)
        bar.addItem_(top)
    return bar


def run(url):
    """Abre la ventana. Al cerrarla termina el programa, así que solo vuelve si este Mac no puede."""
    if NSProcessInfo.processInfo().operatingSystemVersion()[0] < 12:
        log("sin ventana propia, uso el navegador: hace falta macOS 12")
        return False
    app = AppKit.NSApplication.sharedApplication()
    app.setActivationPolicy_(0)
    me = Agenda.alloc().init()
    KEEP.append(me)
    app.setDelegate_(me)
    app.setMainMenu_(menus(me))
    if UN:
        UN.UNUserNotificationCenter.currentNotificationCenter().setDelegate_(me)
    # Que el Mac no duerma la app a mitad de un bloque, sin impedir que se duerma el ordenador
    KEEP.append(NSProcessInfo.processInfo().beginActivityWithOptions_reason_(0x00EFFFFF, "Temporizador de estudio"))
    if TEST:
        timer = NSTimer.timerWithTimeInterval_target_selector_userInfo_repeats_(0.3, me, "poll:", None, True)
        NSRunLoop.mainRunLoop().addTimer_forMode_(timer, NSRunLoopCommonModes)
    me.openAt_(url)
    AppHelper.runEventLoop(installInterrupt=False)
    return True
