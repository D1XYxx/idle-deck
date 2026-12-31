import SwiftUI

extension Color {
    static let base = Color(red:0.062,green:0.079,blue:0.118)
    static let layer = Color(red:0.098,green:0.117,blue:0.163)
    static let mintDeck = Color(red:0.37,green:0.92,blue:0.77)
    static let dim = Color(red:0.645,green:0.69,blue:0.77)
    static let hair = Color.white.opacity(0.09)
}
struct Emblem: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius:7).stroke(Color.mintDeck.opacity(0.5),lineWidth:2.6)
                .frame(width:21,height:28).rotationEffect(.degrees(-22)).offset(x:-6)
            RoundedRectangle(cornerRadius:7).fill(Color.mintDeck).frame(width:22,height:29)
                .overlay(Image(systemName:"moon.fill").font(.system(size:13)).foregroundStyle(Color.base))
                .rotationEffect(.degrees(12)).offset(x:4)
        }.frame(width:37,height:38)
    }
}
struct NightCards: View {
    var body: some View {
        ZStack {
            ForEach(0..<3) { index in
                ZStack {
                    let hue = [Color(red:0.46,green:0.38,blue:0.97),Color(red:0.19,green:0.62,blue:0.98),Color.mintDeck][index]
                    RoundedRectangle(cornerRadius:19).fill(LinearGradient(colors:[hue,hue.opacity(0.53)],startPoint:.topLeading,endPoint:.bottomTrailing)).background(Color.base.clipShape(RoundedRectangle(cornerRadius:19)))
                    RoundedRectangle(cornerRadius:14).stroke(Color.white.opacity(0.34),lineWidth:1).padding(7)
                    if index==2 {
                        Canvas { ctx,size in
                            for i in 0..<32 {
                                let px=15+Double(i*71%108),py=16+Double(i*43%116)
                                let d=Double(i%3+1)
                                ctx.fill(Path(ellipseIn:CGRect(x:px,y:py,width:d,height:d)),with:.color(.white.opacity(0.8)))
                            }
                            for k in 0...2 {
                                var path=Path()
                                let y=Double(110+21*k)
                                path.move(to:CGPoint(x:0,y:y))
                                for j in 0...7 {
                                    path.addLine(to:CGPoint(x:Double(20*j),y:y+Double((j*57+k*29)%39)-18))
                                }
                                path.addLine(to:CGPoint(x:140,y:200));path.addLine(to:CGPoint(x:0,y:200));path.closeSubpath()
                                ctx.fill(path,with:.color(Color.base.opacity(0.4+Double(k)*0.2)))
                            }
                        }.clipShape(RoundedRectangle(cornerRadius:19))
                        Image(systemName:"moon.stars.fill").font(.system(size:52)).foregroundStyle(Color.base).offset(y:-28)
                    } else {
                        Image(systemName:"sparkle").font(.system(size:20)).offset(x:-44,y:-71)
                    }
                }.frame(width:140,height:196).overlay(RoundedRectangle(cornerRadius:19).stroke(.white.opacity(0.28)))
                    .shadow(color:.black.opacity(0.28),radius:13,x:-6,y:9)
                    .rotationEffect(.degrees(Double(index-1)*18-6))
                    .offset(x:CGFloat(index-1)*54,y:index==1 ? -10 : 6)
            }
        }.frame(width:308,height:248)
    }
}
struct DeckButton: ButtonStyle {
    var primary=true
    @Environment(\.isEnabled) var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.system(size:14,weight:.semibold))
            .padding(.horizontal,17).frame(height:42)
            .background(primary ? Color.mintDeck : Color.white.opacity(0.075),in:RoundedRectangle(cornerRadius:11))
            .foregroundStyle(primary ? Color.base : Color.white)
            .opacity(enabled ? (configuration.isPressed ? 0.68 : 1) : 0.38)
    }
}
