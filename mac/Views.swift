import SwiftUI

struct DeckView: View {
    @ObservedObject var deck: Deck
    var body: some View {
        Group {
            if deck.state.stage=="ready" { Dashboard(deck:deck) }
            else { Welcome(deck:deck) }
        }.frame(minWidth:900,minHeight:610)
            .foregroundStyle(.white).background(Color.base).tint(.mintDeck)
            .preferredColorScheme(.dark).ignoresSafeArea()
    }
}
struct Welcome: View {
    @ObservedObject var deck: Deck
    var body: some View {
        HStack(spacing:0) {
            VStack(spacing:14) {
                NightCards()
                Text("Idle Deck").font(.system(size:41,weight:.bold,design:.rounded))
                Text("Карточки и игровое время Steam").font(.system(size:16)).foregroundStyle(Color.dim)
            }.frame(maxWidth:.infinity,maxHeight:.infinity)
                .background(RadialGradient(colors:[Color(red:0.10,green:0.28,blue:0.31),Color.layer],center:UnitPoint(x:0.5,y:0.42),startRadius:12,endRadius:320))
            VStack(alignment:.leading,spacing:19) {
                if deck.state.stage=="welcome" {
                    Text("Подключи Steam").font(.system(size:28,weight:.bold))
                    Text("Отсканируй QR-код в Steam Guard на телефоне и подтверди вход в Idle Deck. Пароль вводить не нужно.").foregroundStyle(Color.dim).lineSpacing(4)
                    Button { deck.begin(false) } label: {
                        Label("Получить QR-код",systemImage:"qrcode").frame(maxWidth:.infinity)
                    }.buttonStyle(DeckButton())
                    Button { deck.begin(true) } label: {
                        Text("Открыть деморежим").frame(maxWidth:.infinity)
                    }.buttonStyle(DeckButton(primary:false))
                    if !deck.error.isEmpty { Text(deck.error).foregroundStyle(.orange) }
                    Divider()
                    Text("Steam запрещает имитацию игрового времени и автоматическое получение наград. Аккаунт могут ограничить или закрыть.").font(.system(size:13)).lineSpacing(3).foregroundStyle(Color.dim)
                    Link("Соглашение Steam, раздел 4 ↗",destination:URL(string:"https://store.steampowered.com/subscriber_agreement/?l=russian#4")!).foregroundStyle(Color.mintDeck).font(.system(size:13))
                } else {
                    VStack(spacing:18) {
                        Text("Вход через Steam").font(.system(size:26,weight:.bold))
                        if let encoded=deck.state.qr,let data=Data(base64Encoded:encoded),let img=NSImage(data:data) {
                            Image(nsImage:img).resizable().interpolation(.none).frame(width:240,height:240).clipShape(RoundedRectangle(cornerRadius:14))
                            Text("Открой Steam Guard на телефоне, отсканируй код и проверь устройство перед подтверждением.").lineSpacing(3)
                        } else {
                            ProgressView().padding()
                            Text(deck.state.stage=="connecting" ? "Подключаюсь к Steam…" : "Запрашиваю QR-код…")
                        }
                        Button("Отмена") { deck.shutdown() }.buttonStyle(DeckButton(primary:false))
                    }.multilineTextAlignment(.center).frame(maxWidth:.infinity)
                }
            }.fixedSize(horizontal:false,vertical:true).font(.system(size:15)).frame(width:330).padding(.horizontal,55)
        }
    }
}

func clockText(_ seconds:Int) -> String {
    let t=max(0,seconds)
    return String(format:"%02d:%02d:%02d",t/3600,(t/60)%60,t%60)
}
struct Dashboard: View {
    @ObservedObject var deck:Deck
    @State var confirm=false
    @State var leaving=false
    var s:Snapshot {deck.state}
    var cards:Bool {deck.cards}
    var live:Bool {s.active != nil}
    var body: some View {
        HStack(spacing:0) {
            sidebar.frame(width:204).background(Color.layer)
            VStack(alignment:.leading,spacing:17) {
                title
                if let a=s.active { active(a) }
                if !s.warning.isEmpty || s.blocked || !s.note.isEmpty {
                    Text(s.blocked ? "Steam занят на другом устройстве." : [s.warning,s.note].filter{!$0.isEmpty}.joined(separator:" "))
                        .lineLimit(3).foregroundStyle(s.blocked || !s.warning.isEmpty ? Color.orange : Color.mintDeck)
                }
                if !s.busy.isEmpty {
                    ProgressView(s.busy).frame(maxWidth:.infinity,maxHeight:.infinity)
                } else {
                    controls
                    list
                }
                Divider()
                footer
            }.padding(.horizontal,29).padding(.top,45).padding(.bottom,22)
        }.alert("Запустить сеанс в Steam?",isPresented:$confirm) {
            Button("Отмена",role:.cancel){}
            Button("Запустить",role:.destructive){deck.start()}
        } message: {Text("Автоматический фарм и имитация часов нарушают раздел 4 соглашения Steam. Valve может ограничить или закрыть аккаунт.")}
        .alert("Остановить сеанс и выйти?",isPresented:$leaving) {
            Button("Отмена",role:.cancel){}
            Button("Выйти",role:.destructive) {deck.shutdown()}
        }
    }
    var sidebar:some View {
        VStack(alignment:.leading,spacing:9) {
            HStack { Emblem();Text("Idle Deck").font(.system(size:21,weight:.bold,design:.rounded)) }.padding(.bottom,27)
            Text("РЕЖИМ").tracking(1.5).font(.system(size:11,weight:.semibold)).foregroundStyle(Color.dim).padding(.leading,10)
            nav("cards","rectangle.stack","Карточки")
            nav("hours","clock","Часы")
            Spacer()
            if !s.demo, let n=s.newItems {
                Text("Новых предметов — \(n)").font(.system(size:12)).foregroundStyle(Color.dim).help("Счётчик всех новых предметов Steam, включая карточки")
            }
            if !s.demo,let link=URL(string:s.profile+"/badges/") {
                Link(destination:link){Label("Значки Steam",systemImage:"arrow.up.right.square")}.foregroundStyle(Color.dim)
            }
            Divider().padding(.vertical,6)
            Label(s.demo ? "Деморежим" : "Steam подключён",systemImage:"circle.fill").font(.system(size:13,weight:.semibold)).foregroundStyle(Color.mintDeck)
            Text(s.demo ? "Данные для примера" : String(s.profile.split(separator:"/").last ?? "")).font(.system(size:12)).foregroundStyle(Color.dim).textSelection(.enabled)
            Button {if live {leaving=true} else {deck.shutdown()}} label: {
                Label(s.demo ? "Выйти из демо" : "Выйти из Steam",systemImage:"arrow.right.square").foregroundStyle(Color.dim)
            }.buttonStyle(.plain).padding(.top,10)
        }.padding(.horizontal,18).padding(.top,48).padding(.bottom,29)
    }
    func nav(_ mode:String,_ symbol:String,_ title:String) -> some View {
        let chosen=deck.mode==mode
        return Button { deck.change(mode) } label:{
            HStack(spacing:11) {
                Image(systemName:symbol).frame(width:19)
                Text(title).font(.system(size:15,weight:.medium))
                Spacer()
            }.padding(12).foregroundStyle(chosen ? Color.mintDeck : Color.dim)
            .background(chosen ? Color.mintDeck.opacity(0.11) : Color.clear,in:RoundedRectangle(cornerRadius:10)).contentShape(Rectangle())
        }.buttonStyle(.plain).disabled(live && !chosen)
    }
    var title:some View {
        HStack {
            VStack(alignment:.leading,spacing:6) {
                Text(cards ? "Фарм карточек" : "Игровое время").font(.system(size:27,weight:.bold))
                Text(cards ? ((s.scanned ?? 0)>0 && s.cardsReady ? "Проверено счётчиков Steam — \(s.scanned ?? 0)" : "По одной игре до исчерпания карточек") : "До 32 игр одновременно").font(.system(size:14)).foregroundStyle(Color.dim)
            }
            Spacer()
            if !s.demo {
                Button { deck.send(["cmd":"refresh"]) } label: { Label("Обновить",systemImage:"arrow.clockwise") }
                    .buttonStyle(DeckButton(primary:false)).disabled(!s.busy.isEmpty).help(live ? "Проверить текущие игры в Steam" : "Загрузить библиотеку и значки")
            }
        }
    }
    func active(_ a:Session) -> some View {
        HStack {
            VStack(alignment:.leading,spacing:5) {
                Text(cards ? (s.games.first{$0.id==a.queue.first}?.name ?? "Сеанс") : "Игр в сеансе — \(a.queue.count)").font(.headline).lineLimit(1)
                if let stamp = cards ? s.checkedAt : s.minutesAt, !s.demo {
                    let when=Date(timeIntervalSince1970:stamp/1000).formatted(date:.omitted,time:.standard)
                    Text("Проверено в \(when)" + (cards ? " · Выпало за сеанс — \(a.collected)" : "")).font(.subheadline).foregroundStyle(Color.dim)
                } else {
                    Text(s.demo ? "Симуляция без Steam" : (a.queue.contains(s.steamApp ?? 0) ? "Steam видит игру · Проверка каждые 3 мин" : "Статус отправлен · Проверка каждые 3 мин")).font(.subheadline).foregroundStyle(Color.dim)
                }
                if s.partialTime == true {
                    Text("Steam не вернул время для части игр").font(.caption).foregroundStyle(Color.orange)
                }
                if cards && a.rotation>0 && a.queue.count>1 && !s.demo {
                    TimelineView(.periodic(from:.now,by:1)) { ctx in
                        let elapsed=Int(ctx.date.timeIntervalSince1970-a.lastDrop/1000)
                        let remaining=a.rotation*60-elapsed
                        Text(remaining>0 ? "Без выпадений ещё "+clockText(remaining)+" → в конец очереди" : "Смена игры после проверки остатка").font(.caption).monospacedDigit().foregroundStyle(Color.dim)
                    }
                }
            }
            Spacer()
            TimelineView(.periodic(from:.now,by:1)) { ctx in
                let now=ctx.date.timeIntervalSince1970
                VStack(alignment:.trailing,spacing:3) {
                    Text(a.until>0 ? "Осталось" : "Прошло").font(.caption).foregroundStyle(Color.dim)
                    Text(clockText(Int(a.until>0 ? a.until/1000-now : now-a.started/1000))).monospacedDigit().font(.system(size:17,weight:.medium))
                }.padding(.trailing,6)
            }
            if cards { Button("Пропустить"){deck.send(["cmd":"next"])}.buttonStyle(DeckButton(primary:false)) }
        }.padding(13).background(Color.mintDeck.opacity(0.09),in:RoundedRectangle(cornerRadius:12))
    }
    var controls:some View {
        HStack(spacing:14) {
            HStack {
                Image(systemName:"magnifyingglass")
                TextField("Название или AppID",text:$deck.query).textFieldStyle(.plain).foregroundStyle(.white)
                if !deck.query.isEmpty {Button {deck.query=""} label:{Image(systemName:"xmark.circle.fill")}.buttonStyle(.plain)}
            }.foregroundStyle(Color.dim).padding(.horizontal,12).frame(height:37).background(Color.layer,in:RoundedRectangle(cornerRadius:9))
            if !live { Toggle("Выбранные",isOn:$deck.onlySelected).toggleStyle(.checkbox) }
            if !live {
                if cards {
                    Button(deck.picks.isEmpty ? "Выбрать все":"Снять все") {
                        deck.excluded=deck.picks.isEmpty ? [] : Set(deck.candidates.map(\.id))
                    }.buttonStyle(.plain).foregroundStyle(Color.mintDeck)
                } else {Button("Снять все"){deck.selected=[]}.buttonStyle(.plain).foregroundStyle(Color.mintDeck).disabled(deck.selected.isEmpty)}
            }
        }
    }
    var list:some View {
        let games=deck.candidates.filter { game in
            let match=deck.query.isEmpty || game.name.localizedCaseInsensitiveContains(deck.query) || String(game.id).contains(deck.query)
            if let active=s.active {return match && active.queue.contains(game.id)}
            return match && (!deck.onlySelected || deck.chosen(game))
        }
        return VStack(spacing:0) {
            HStack {
                Text("ИГРА").padding(.leading,37)
                Spacer()
                Text("В STEAM").frame(width:100,alignment:.trailing).help("Последнее время от Steam. Данные могут обновляться с задержкой.")
                if cards { Text("ОСТАЛОСЬ").frame(width:102,alignment:.trailing) }
            }.font(.system(size:11,weight:.semibold)).tracking(1).foregroundStyle(Color.dim).padding(.horizontal,12).frame(height:30)
            if games.isEmpty {
                VStack(spacing:12) {
                    Image(systemName:cards ? "rectangle.stack" : "gamecontroller").font(.system(size:32))
                    Text(!deck.query.isEmpty || deck.onlySelected ? "Нет подходящих игр" : cards ? (s.cardsReady ? "Нет доступных игр с карточками" : "Остаток карточек неизвестен") : "Библиотека пуста")
                }.foregroundStyle(Color.dim).frame(maxWidth:.infinity,maxHeight:.infinity)
            } else {
                ScrollView {
                    LazyVStack(spacing:0) {
                        ForEach(games) { g in
                            if live { row(g) } else {
                                Button {deck.toggle(g)} label:{ row(g) }.buttonStyle(.plain)
                                    .disabled(!cards && deck.selected.count>=32 && !deck.chosen(g))
                            }
                            Divider()
                        }
                    }
                }
            }
        }
    }
    func row(_ g:Game) -> some View {
        let selected=deck.chosen(g)
        let playing=live && (!cards || s.active?.queue.first==g.id)
        return HStack(spacing:12) {
            Image(systemName:playing ? "waveform" : selected ? "checkmark.square.fill":"square")
                .font(.system(size:17)).foregroundStyle(selected ? Color.mintDeck : Color.dim).frame(width:21)
            let color:[Color]=[.blue,.orange,.purple,.indigo,.teal,.pink]
            let hue=color[(g.id/10)%6]
            Text(String(g.name.prefix(1))).font(.system(size:18,weight:.bold,design:.rounded)).foregroundStyle(.white)
                .frame(width:38,height:38).background(LinearGradient(colors:[hue.opacity(0.88),hue.opacity(0.32)],startPoint:.topLeading,endPoint:.bottomTrailing),in:RoundedRectangle(cornerRadius:9))
            VStack(alignment:.leading,spacing:4) {
                Text(g.name).font(.system(size:14,weight:.medium)).lineLimit(1)
                Text("AppID \(String(g.id))").font(.system(size:11)).foregroundStyle(Color.dim)
            }
            Spacer()
            Text("\(g.minutes/60) ч \(g.minutes%60) мин").monospacedDigit().font(.system(size:12)).foregroundStyle(Color.dim).frame(width:100,alignment:.trailing)
            if cards {
                HStack(spacing:6) {Image(systemName:"rectangle.stack.fill");Text("\(g.cards)")}.foregroundStyle(Color.mintDeck).frame(width:98,alignment:.trailing)
            }
        }.padding(.horizontal,12).frame(height:65).background(playing ? Color.mintDeck.opacity(0.06):Color.clear).contentShape(Rectangle())
    }
    var footer:some View {
        let picks=deck.picks
        return HStack(spacing:14) {
            VStack(alignment:.leading,spacing:5) {
                Text((live && cards ? "В очереди — " : "Игр выбрано — ") + String(s.active?.queue.count ?? picks.count)).font(.system(size:14,weight:.semibold))
                Text(cards && !s.cardsReady ? "Остаток неизвестен" : cards ? "Осталось карточек — \(picks.filter{s.active?.queue.contains($0.id) ?? true}.reduce(0){$0+$1.cards})" : "Всего игр — \(s.games.count)").foregroundStyle(Color.dim)
            }
            Spacer()
            if live {
                Button {deck.send(["cmd":"stop"])} label:{Label("Остановить",systemImage:"stop.fill")}.buttonStyle(DeckButton())
            } else {
                if cards && picks.count>1 {
                    VStack(alignment:.leading,spacing:3) {
                        Text("Смена без выпадений").font(.caption).foregroundStyle(Color.dim)
                        Picker("Смена игры",selection:$deck.rotation) {
                            Text("Не менять").tag(0)
                            ForEach([15,30,60,90],id:\.self){ n in Text("Через \(n) мин").tag(n) }
                        }.labelsHidden().frame(width:133)
                    }.help("При отсутствии новых карточек игра отправится в конец очереди. Таймер сеанса продолжит отсчёт.")
                }
                VStack(alignment:.leading,spacing:3) {
                    Text("Весь сеанс").font(.caption).foregroundStyle(Color.dim)
                    Picker("Таймер",selection:$deck.minutes) {
                    Text("Без таймера").tag(0);Text("10 минут").tag(10);Text("30 минут").tag(30)
                    ForEach([60,120,240,480],id:\.self){ n in Text("\(n/60) ч").tag(n) }
                    }.labelsHidden().frame(width:125)
                }
                Button {if s.demo {deck.start()} else {confirm=true}} label:{
                    Label(s.demo ? "Запустить демо":"Запустить",systemImage:"play.fill")
                }.buttonStyle(DeckButton()).disabled(picks.isEmpty || !s.busy.isEmpty || s.blocked || (cards && !s.cardsReady))
            }
        }
    }
}
