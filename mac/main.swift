import SwiftUI
import AppKit

class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let deck=Deck()
    var window:NSWindow!
    var item:NSStatusItem!
    func applicationDidFinishLaunching(_ notification:Notification) {
        let top=NSMenu()
        let main=NSMenu()
        top.addItem(withTitle:"Idle Deck",action:nil,keyEquivalent:"").submenu=main
        main.addItem(withTitle:"Показать Idle Deck",action:#selector(show),keyEquivalent:"0").target=self
        main.addItem(withTitle:"Скрыть",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        main.addItem(withTitle:"Закрыть окно",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        main.addItem(withTitle:"Завершить Idle Deck",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit=NSMenu(title:"Правка")
        top.addItem(withTitle:"Правка",action:nil,keyEquivalent:"").submenu=edit
        for (title,action,key) in [("Вырезать","cut:","x"),("Скопировать","copy:","c"),("Вставить","paste:","v"),("Выбрать всё","selectAll:","a")] {
            edit.addItem(withTitle:title,action:Selector(action),keyEquivalent:key)
        }
        NSApp.mainMenu=top
        item=NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
        item.button?.image=NSImage(systemSymbolName:"moon.stars",accessibilityDescription:"Idle Deck")
        item.button?.toolTip="Idle Deck"
        let menu=NSMenu(); menu.delegate=self;item.menu=menu
        let rect=NSRect(x:0,y:0,width:990,height:672)
        window=NSWindow(contentRect:rect,styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.title="Idle Deck";window.titleVisibility = .hidden
        window.titlebarAppearsTransparent=true;window.isReleasedWhenClosed=false
        window.appearance=NSAppearance(named:.darkAqua)
        window.contentView=NSHostingView(rootView:DeckView(deck:deck))
        window.minSize=CGSize(width:900,height:610)
        window.setFrame(rect,display:false); window.center()
        show()
        if CommandLine.arguments.contains("--demo") {deck.begin(true)}
        if CommandLine.arguments.contains("--smoke-test") {test(0)}
    }
    func test(_ n:Int) {
        DispatchQueue.main.asyncAfter(deadline:.now()+0.9) { [self] in
            let v=window.contentView!
            let b=v.bitmapImageRepForCachingDisplay(in:v.bounds)!
            v.cacheDisplay(in:v.bounds,to:b)
            try! b.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:"screen-\(n).png"))
            switch n {
            case 0: deck.begin(true)
            case 1: precondition(deck.state.demo && deck.picks.count==5); deck.start()
            case 2: precondition(deck.state.active?.queue.count==5); deck.send(["cmd":"next"])
            case 3: precondition(deck.state.active?.queue.count==4);deck.send(["cmd":"stop"])
            case 4: precondition(deck.state.active==nil);deck.change("hours");deck.toggle(deck.state.games[0]);deck.minutes=60;deck.start()
            case 5: precondition(deck.state.active?.mode=="hours"); deck.shutdown()
            default: print("Swift UI + demo OK");NSApp.terminate(nil);return
            }
            test(n+1)
        }
    }
    @objc func show() {
        NSApp.activate(ignoringOtherApps:true);window.makeKeyAndOrderFront(nil)
    }
    @objc func stop() {deck.send(["cmd":"stop"])}
    func menuNeedsUpdate(_ menu:NSMenu) {
        menu.removeAllItems()
        let a=deck.state.active
        let label=a==nil ? "Нет активного сеанса" : ((deck.state.demo ? "Демо · " : "") + (a?.mode=="cards" ? "Фарм карточек":"Игровое время"))
        menu.addItem(withTitle:label,action:nil,keyEquivalent:"")
        menu.addItem(withTitle:"Открыть Idle Deck",action:#selector(show),keyEquivalent:"").target=self
        if a != nil { menu.addItem(withTitle:"Остановить сеанс",action:#selector(stop),keyEquivalent:"").target=self }
        menu.addItem(.separator())
        menu.addItem(withTitle:"Завершить Idle Deck",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {show();return true}
    func applicationWillTerminate(_ notification:Notification) {deck.shutdown()}
}
signal(SIGPIPE,SIG_IGN)
let app=NSApplication.shared
let delegate=AppDelegate()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
