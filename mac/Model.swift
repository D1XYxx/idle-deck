import SwiftUI
import Foundation

struct Game: Decodable, Identifiable {
    let id: Int
    let name: String
    let minutes: Int
    let cards: Int
}
struct Session: Decodable {
    let mode: String
    let queue: [Int]
    let started: Double
    let until: Double
    let collected: Int
    let rotation: Int
    let lastDrop: Double
    let since: Double
}
struct Snapshot: Decodable {
    var stage = "welcome", busy = "", warning = "", note = "", profile = ""
    var games: [Game] = []
    var demo = false, cardsReady = false, blocked = false
    var qr: String?
    var steamApp: Int?
    var scanned: Int?
    var newItems: Int?
    var checkedAt: Double?
    var minutesAt: Double?
    var partialTime: Bool?
    var active: Session?
}
class Deck: ObservableObject {
    @Published var state = Snapshot()
    @Published var error = ""
    @Published var mode = "cards"
    @Published var selected = Set<Int>()
    @Published var excluded = Set<Int>()
    @Published var query = ""
    @Published var minutes = 0
    @Published var rotation = 30
    @Published var onlySelected = false
    private var worker: Process?
    private var input: FileHandle?
    private var generation = UUID()
    var cards: Bool { mode == "cards" }
    var candidates: [Game] {
        if let running=state.active {
            let games=Dictionary(uniqueKeysWithValues:state.games.map{($0.id,$0)})
            return running.queue.compactMap {games[$0]}
        }
        if !cards { return state.games }
        return state.games.filter { $0.cards > 0 }.sorted {
            if $0.minutes >= 120 && $1.minutes < 120 {return true}
            if $1.minutes >= 120 && $0.minutes < 120 {return false}
            return $0.cards == $1.cards ? $0.name < $1.name : $0.cards > $1.cards
        }
    }
    func chosen(_ g: Game) -> Bool { cards ? !excluded.contains(g.id) : selected.contains(g.id) }
    var picks: [Game] { candidates.filter(chosen) }
    func change(_ to: String) {
        mode=to; query=""; onlySelected=false
    }
    func toggle(_ game: Game) {
        if cards {
            if excluded.remove(game.id) == nil { excluded.insert(game.id) }
        } else if selected.remove(game.id) == nil && selected.count < 32 {selected.insert(game.id)}
    }
    func start() {
        send(["cmd":"start","ids":picks.map(\.id),"minutes":minutes,"mode":mode,"rotation":rotation])
    }
    func send(_ command: [String:Any]) {
        guard var data = try? JSONSerialization.data(withJSONObject:command), let input else {return}
        data.append(10)
        do { try input.write(contentsOf:data) } catch { shutdown(); self.error="Нет связи с фоновым процессом." }
    }
    func shutdown() {
        generation=UUID()
        if let pipe=input {
            try? pipe.write(contentsOf:Data("{\"cmd\":\"quit\"}\n".utf8))
            try? pipe.close()
        }
        if let old=worker {
            DispatchQueue.global().asyncAfter(deadline:.now()+2) { if old.isRunning {old.terminate()} }
        }
        input=nil; worker=nil
        change("cards"); excluded=[]; selected=[]; minutes=0; error=""
        state=Snapshot()
    }
    func begin(_ demo: Bool) {
        shutdown()
        let token=generation
        let p=Process(), incoming=Pipe(), outgoing=Pipe()
        let contents=Bundle.main.bundleURL.appendingPathComponent("Contents")
        p.executableURL=contents.appendingPathComponent("Helpers/node")
        p.arguments=[contents.appendingPathComponent("Resources/engine/main.cjs").path]
        p.environment=["PATH":"/usr/bin:/bin","LANG":"en_US.UTF-8","HOME":NSHomeDirectory()]
        p.standardInput=incoming; p.standardOutput=outgoing; p.standardError=FileHandle.nullDevice
        state.stage="loading"
        do { try p.run() } catch {
            state=Snapshot(); self.error="Не удалось запустить компонент Steam."; return
        }
        worker=p; input=incoming.fileHandleForWriting
        let reader=outgoing.fileHandleForReading
        DispatchQueue.global(qos:.userInitiated).async { [weak self] in
            var buffer=Data()
            while true {
                let chunk=reader.availableData
                if chunk.isEmpty {break}
                buffer.append(chunk)
                while let end=buffer.firstIndex(of:10) {
                    let line=Data(buffer[..<end])
                    buffer.removeSubrange(...end)
                    if let s=try? JSONDecoder().decode(Snapshot.self,from:line) {
                        DispatchQueue.main.async { [weak self] in
                            guard let self, self.generation==token else {return}
                            self.state=s
                            if s.busy.isEmpty { self.selected.formIntersection(s.games.map(\.id)) }
                        }
                    } else if let issue=try? JSONDecoder().decode([String:String].self,from:line)["error"] {
                        DispatchQueue.main.async { [weak self] in
                            guard let self, self.generation==token else {return}
                            self.shutdown(); self.error=issue
                        }
                    }
                }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self, self.generation==token else {return}
                self.shutdown(); self.error="Сеанс прерван. Попробуй подключиться снова."
            }
        }
        send(["cmd":demo ? "demo":"login"])
        DispatchQueue.main.asyncAfter(deadline:.now()+45) { [weak self] in
            guard let self, self.generation==token, self.state.stage=="loading" else {return}
            self.shutdown(); self.error="Время ожидания истекло. Проверь доступ к Steam."
        }
    }
}
