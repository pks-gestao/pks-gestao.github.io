/* MAPA PKS (PCP › MAPA PKS, pedido do Chai, 04/12/2026): cópia do Mapa PKS em 3D do Gestão Vaeso (Planejamento de recursos), sem a carga do orçamento.
   Com o galpão do estoque à esquerda (mesmo tamanho) e galpao('inteiro'|'fabrica'|'estoque') para ver os dois ou só um.
   three.js 0.169.0 do jsDelivr. Mudanças: ver o comentário dos avatares. */
/* Mapa PKS em 3D (three.js): a fábrica de injeção com as injetoras pintadas pela carga do plano do orçamento.
   Veio da prévia de 02/12/2026 (relatorios/fabrica-previa/mapa3d.js), aprovada pelo Chai. Carrega só quando a subaba abre (CargaMapa.jsx).
   criarMapa(palco, { maquinas, aoEscolher }) devolve { pintar(carga), escolher(id), vista(nome), zoom(f), carga(sim), nomes(sim), ponte(sim),
   avatares(sim), fundo(), destruir() }. maquinas = MAQUINAS_PKS (planta-pks.js) com os nomes do cadastro. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/+esm'
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/controls/OrbitControls.js/+esm'
import { RoundedBoxGeometry } from 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/geometries/RoundedBoxGeometry.js/+esm'

/* ---------- planta da fábrica (planta-pks.js do Gestão Vaeso) ---------- */
/* Planta física da fábrica de injeção (PKS), para o Mapa PKS em 3D (carga-mapa3d.js). Só posição; nome e tonelagem vêm do cadastro de injetoras.
   Unidade = 0,1 m, origem no canto de cima à esquerda do desenho do Excel.
   r = [x, y, largura, altura]; molde = lado do fechamento; frente = lado da bancada do operador */
export const PLANTA = { W: 273, H: 475 }
const LAYOUT = {
  // troca de lugar (Chai, 03/12/2026): a 21 foi para o lugar da 19 e a 19 para o da 21; a 24 foi para o lugar da 20 e a 20 para o da 24
  21: { r: [51, 105, 95, 18], molde: 'l', frente: 'n' }, 15: { r: [146, 105, 98, 18], molde: 'o', frente: 'n' },
  24: { r: [51, 129, 95, 18], molde: 'l', frente: 's' }, 1: { r: [146, 129, 98, 18], molde: 'o', frente: 's' },
  19: { r: [51, 188, 95, 18], molde: 'l', frente: 'n' }, 22: { r: [146, 188, 98, 18], molde: 'o', frente: 'n' },
  23: { r: [51, 212, 95, 18], molde: 'l', frente: 's' }, 20: { r: [146, 212, 98, 18], molde: 'o', frente: 's' },
  17: { r: [101, 262, 45, 65], molde: 'n', frente: 'o' }, 18: { r: [196, 262, 48, 65], molde: 'n', frente: 'o' },
  ROMI: { r: [101, 344, 45, 65], molde: 'n', frente: 'o' },
}
export const AREAS = {
  bancadaTopo: [51, 0, 222, 32], moldes: [51, 32, 145, 48], bancadaDir: [196, 32, 77, 48],
  refeitorio: [196, 344, 77, 49], banheiro: [196, 393, 77, 82], escada: [101, 458, 95, 17],
}
// As injetoras que estão no galpão. A ROMI (220 t) é a 25 do cadastro (migração 2026-12-02h); no 3D ela mantém o id 'ROMI'.
const ROMI_NUM = '25'
const NA_PLANTA = [[19, 160], [15, 160], [20, 160], [1, 90], [21, 200], [22, 250], [23, 250], [24, 250], [17, 550], [18, 380]]

// Máquinas do 3D: as da planta, com o nome e a tonelagem do cadastro quando a injetora está cadastrada
export function maquinasDaPlanta(cadastro = []) {
  const porId = new Map(cadastro.map((m) => [String(m.id), m]))
  const romi = porId.get(ROMI_NUM) || null
  return [
    ...NA_PLANTA.map(([num, ton]) => {
      const c = porId.get(String(num))
      return { id: String(num), cad: c ? c.id : null, nome: c?.nome || `${num}-${ton}T`, ton: c?.ton || ton, marca: 'Haitian', ...LAYOUT[num] }
    }),
    { id: 'ROMI', cad: romi ? romi.id : null, nome: romi?.nome || 'ROMI', ton: romi?.ton || null, marca: 'Romi', ...LAYOUT.ROMI },
  ]
}


const nf = (v, c = 0) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: c })
const h = v => `${nf(v)} h`

export function criarMapa(palco, opcoes = {}) {
  const MAQS = opcoes.maquinas || []
  const ouvintes = []
  const ouvir = (alvo, ev, f) => { alvo.addEventListener(ev, f); ouvintes.push([alvo, ev, f]) }
  const E = 0.1 // metros por unidade da planta
  const W = 20.5, L = PLANTA.H * E, ALT = 8 // galpão em metros (largura provisória, até chegarem as medidas reais)
  const JUNTA = 146 // x da planta onde as duas injetoras de cada fileira se encostam
  // à esquerda da junta vale 0,1 m por unidade; à direita a planta encolhe até a parede (corredor da direita só para uma pessoa)
  const J = 12.1 // metros da parede da esquerda até a junta (corredor da esquerda com uns 4,6 m)
  const XE = 2.0, ZN = 2.0 // parede da esquerda (corredor para dois paletes) e parede do fundo (ferramentaria mais curta)
  const X = (u) => u <= JUNTA ? u * J / JUNTA : J + (u - JUNTA) * (W - J) / (PLANTA.W - JUNTA)
  const C = { verde: 0x375249, off: 0xF5F0E8, tiffany: 0xA8D8D0, branco: 0xF0F0EC, azulH: 0x1E3A8A, cinza: 0x8E9398, madeira: 0xD9C29C, kraft: 0xC9A47A, vermelho: 0xD0262E, amarelo: 0xF2C200 }
  const FONTE = '"Neue Haas Grotesk","Helvetica Neue",Helvetica,Arial,sans-serif'
  const CORES_SIT = { ok: 0x4f7d6c, atencao: 0xE0A21B, acima: 0xC8352B, vazia: 0xA7A49C }

  /* ---------- texturas em canvas ---------- */
  function sorteio(s) { let x = s; return () => ((x = (x * 16807) % 2147483647) / 2147483647) }
  function tex(tam, desenhar, rx = 1, ry = 1, alt = tam) {
    const cv = document.createElement('canvas'); cv.width = tam; cv.height = alt
    desenhar(cv.getContext('2d'), tam, alt)
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t
  }
  const tijolo = (ctx, t) => {
    const r = sorteio(11); ctx.fillStyle = '#d6c4ad'; ctx.fillRect(0, 0, t, t)
    const bh = t / 16, bw = t / 8
    for (let l = 0; l < 16; l++) for (let c = -1; c < 9; c++) {
      const x = c * bw + (l % 2 ? bw / 2 : 0), tom = r()
      ctx.fillStyle = `rgb(${178 + tom * 30},${86 + tom * 22},${52 + tom * 14})`
      ctx.fillRect(x + 2, l * bh + 2, bw - 4, bh - 4)
    }
  }
  const piso = (ctx, t) => {
    const r = sorteio(5); ctx.fillStyle = '#b9bec2'; ctx.fillRect(0, 0, t, t)
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(${r() > .5 ? '255,255,255' : '60,70,80'},${0.03 + r() * 0.04})`; ctx.beginPath(); ctx.arc(r() * t, r() * t, 20 + r() * 90, 0, 7); ctx.fill() }
    for (let i = 0; i < 3000; i++) { ctx.fillStyle = `rgba(40,40,40,${r() * 0.08})`; ctx.fillRect(r() * t, r() * t, 1.5, 1.5) }
    ctx.strokeStyle = 'rgba(80,85,90,.25)'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, t, t)
  }
  const janela = (ctx, t, a) => {
    ctx.fillStyle = '#f4f4f0'; ctx.fillRect(0, 0, t, a)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = '#c9dde4'; ctx.fillRect(10 + i * (t - 20) / 4 + 4, 10 + j * (a - 20) / 3 + 4, (t - 20) / 4 - 8, (a - 20) / 3 - 8) }
  }
  function texto(linhas, { larg = 512, alt = 160, fundo = '#FFFFFF', borda = '#375249', cor = '#375249', tam = 70 } = {}) {
    return tex(larg, (ctx) => {
      if (fundo) { ctx.fillStyle = fundo; ctx.beginPath(); ctx.roundRect(4, 4, larg - 8, alt - 8, 28); ctx.fill() }
      if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = 7; ctx.beginPath(); ctx.roundRect(4, 4, larg - 8, alt - 8, 28); ctx.stroke() }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      const ls = linhas.map(l => typeof l === 'string' ? { t: l } : l), tot = ls.reduce((s, t) => s + (t.tam || tam) * 1.05, 0)
      let y = alt / 2 - tot / 2
      for (const t of ls) {
        const a = (t.tam || tam) * 1.05
        ctx.font = `${t.peso || 700} ${t.tam || tam}px ${FONTE}`; ctx.fillStyle = t.cor || cor
        ctx.fillText(t.t, larg / 2, y + a / 2); y += a
      }
    }, 1, 1, alt)
  }

  /* ---------- cena ---------- */
  let renderer
  renderer = new THREE.WebGLRenderer({ antialias: true }) // sem WebGL lança erro: a tela mostra o aviso
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  palco.appendChild(renderer.domElement)
  const cena = new THREE.Scene()
  const fundoCor = () => { const c = getComputedStyle(palco).getPropertyValue('--fundo').trim() || '#F5F0E8'; try { cena.background = new THREE.Color(c) } catch { cena.background = new THREE.Color('#F5F0E8') } }
  fundoCor()
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400)
  const ctl = new OrbitControls(camera, renderer.domElement)
  ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.495; ctl.minDistance = 2; ctl.maxDistance = 120
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d2c6, 1.5); cena.add(hemi)
  const sol = new THREE.DirectionalLight(0xfff6e8, 1.6); sol.position.set(W / 2 - 12, 40, L / 2 + 10); sol.target.position.set(W / 2, 0, L / 2)
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0006; sol.shadow.radius = 4
  Object.assign(sol.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 100 })
  cena.add(sol, sol.target)

  const mats = new Map()
  const mat = (cor, o = {}) => { const k = cor + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.7, metalness: 0.05, ...o })); return mats.get(k) }
  function caixa(w, h, d, m, x, y, z, pai = cena, sombra = true) {
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m)
    me.position.set(x, y, z); me.castShadow = sombra; me.receiveShadow = true; pai.add(me); return me
  }
  function cil(rt, rb, h, m, x, y, z, pai = cena, seg = 24) {
    const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof m === 'number' ? mat(m) : m)
    me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; pai.add(me); return me
  }
  function placa(textura, w, h, x, y, z, rotY = 0, pai = cena) {
    const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textura, roughness: 0.8, transparent: true }))
    me.position.set(x, y, z); me.rotation.y = rotY; pai.add(me); return me
  }
  const noChao = (r) => ({ x: (X(r[0]) + X(r[0] + r[2])) / 2, z: (r[1] + r[3] / 2) * E, w: X(r[0] + r[2]) - X(r[0]), d: r[3] * E })

  const rotulos = []
  function rotulo(linhas, x, y, z, larg = 3.2, cfg) {
    const t = texto(linhas, cfg), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }))
    sp.scale.set(larg, larg * 160 / 512, 1); sp.position.set(x, y, z); sp.renderOrder = 10; sp.userData.larg = larg; cena.add(sp); rotulos.push(sp); return sp
  }

  /* piso e marcações */
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(W - XE, L - ZN), new THREE.MeshStandardMaterial({ map: tex(512, piso, (W - XE) / 6, (L - ZN) / 6), roughness: 0.55 }))
  chao.rotation.x = -Math.PI / 2; chao.position.set((XE + W) / 2, 0, (ZN + L) / 2); chao.receiveShadow = true; cena.add(chao)
  const pintura = (x1, z1, x2, z2, cor, y = 0.004) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), new THREE.MeshStandardMaterial({ color: cor, roughness: 0.45 })); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.receiveShadow = true; cena.add(m); return m }
  const PORTAO = X(101) // o portão vai da parede da esquerda até o pé da escada
  const faixa = (x1, z1, x2, z2) => pintura(x1, z1, x2, z2, C.amarelo, 0.006)
  // corredor pintado de azul com faixa amarela nas duas laterais (só nos lados compridos; a faixa abre onde outro corredor chega)
  function corredor(x1, z1, x2, z2, cortes = []) {
    pintura(x1, z1, x2, z2, 0x2F6FB4)
    const emZ = (z2 - z1) >= (x2 - x1), F = 0.12, [a1, a2] = emZ ? [z1, z2] : [x1, x2]
    const linha = (b1, b2, fixo) => emZ ? faixa(fixo - F / 2, b1, fixo + F / 2, b2) : faixa(b1, fixo - F / 2, b2, fixo + F / 2)
    ;[emZ ? x1 + F / 2 : z1 + F / 2, emZ ? x2 - F / 2 : z2 - F / 2].forEach((fixo, lado) => {
      let ini = a1
      for (const [c1, c2] of cortes.filter(c => c[2] === lado).sort((a, b) => a[0] - b[0])) { if (c1 > ini) linha(ini, c1, fixo); ini = Math.max(ini, c2) }
      if (a2 > ini) linha(ini, a2, fixo)
    })
  }
  corredor(XE, ZN, 4.4, 44.2, [[8.25, 9.4, 1], [15.8, 17.7, 1], [24.2, 25.4, 1], [3.0, 5.8, 0], [37.0, 39.8, 0]])          // corredor da esquerda, até a abertura do moinho no fundo
  corredor(4.3, 8.25, W - 0.9, 9.4)                                                  // entre a ferramentaria e a 1ª fileira
  corredor(4.3, 15.8, W - 0.9, 17.7)                                                 // entre 20/1 e 21/22
  corredor(4.3, 24.2, 16.4, 25.4)                                                    // entre 23/24 e 17/18
  corredor(W - 0.9, 8.25, W, 34.4, [[8.25, 9.4, 0], [15.8, 17.7, 0]])                 // corredor estreito da direita (uma pessoa)
  corredor(XE, 44.2, 15.4, L, [[XE, 4.4, 0], [14.0, 15.4, 0], [8.2, 15.4, 1]])           // do portão acompanhando a escada até a parede
  corredor(14.0, 34.4, 15.4, 44.2)                                                   // na frente das portas do banheiro e do refeitório

  /* paredes de tijolo (só por dentro: de fora a câmera vê através) */
  function parede(comp, x, z, rotY, alt = ALT, y = alt / 2) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(comp, alt), new THREE.MeshStandardMaterial({ map: tex(512, tijolo, comp / 2.6, alt / 2.6), roughness: 0.9 }))
    m.position.set(x, y, z); m.rotation.y = rotY; m.receiveShadow = true; cena.add(m); return m
  }
  const ALT_PORTAO = 5.2, LP = PORTAO - 1.0 // o portão para a 1 m do pé da escada
  const MO = [XE + 0.15, XE + 2.95], ALT_MO = 2.2 // abertura para a sala do moinho, no fim do corredor da esquerda
  parede(W - MO[1], (MO[1] + W) / 2, ZN, 0); parede(MO[0] - XE, (XE + MO[0]) / 2, ZN, 0); parede(MO[1] - MO[0], (MO[0] + MO[1]) / 2, ZN, 0, ALT - ALT_MO, (ALT + ALT_MO) / 2)
  {
    const xm = (MO[0] + MO[1]) / 2, lm = MO[1] - MO[0]
    const fundo = new THREE.Mesh(new THREE.PlaneGeometry(lm + 1.4, ALT_MO + 0.4), mat(0x4B4F54)); fundo.position.set(xm, (ALT_MO + 0.4) / 2, ZN - 2.6); cena.add(fundo)
    const pisoM = new THREE.Mesh(new THREE.PlaneGeometry(lm, 2.6), mat(0x9A9EA2)); pisoM.rotation.x = -Math.PI / 2; pisoM.position.set(xm, 0.002, ZN - 1.3); cena.add(pisoM)
    for (const x of [MO[0], MO[1]]) { const ld = new THREE.Mesh(new THREE.PlaneGeometry(2.6, ALT_MO), mat(0x6A6E73, { side: THREE.DoubleSide })); ld.rotation.y = Math.PI / 2; ld.position.set(x, ALT_MO / 2, ZN - 1.3); cena.add(ld) }
    const teto = new THREE.Mesh(new THREE.PlaneGeometry(lm, 2.6), mat(0x5A5E63, { side: THREE.DoubleSide })); teto.rotation.x = Math.PI / 2; teto.position.set(xm, ALT_MO, ZN - 1.3); cena.add(teto)
    caixa(0.12, ALT_MO, 0.2, 0x8E9398, MO[0] - 0.06, ALT_MO / 2, ZN + 0.05); caixa(0.12, ALT_MO, 0.2, 0x8E9398, MO[1] + 0.06, ALT_MO / 2, ZN + 0.05); caixa(lm + 0.24, 0.12, 0.2, 0x8E9398, xm, ALT_MO + 0.06, ZN + 0.05)
  }
  const AB = [44.3, 47.1] // passagem aberta na parede da esquerda, junto do portão (sem porta, sempre aberta)
  // passagens para o galpão do estoque (Chai, 04/12/2026): no fundo, no meio (frente da expedição) e junto dos portões
  const PASS = [[3.0, 5.8], [37.0, 39.8], AB]
  function paredeComum(x, rotY, dx) {
    let z0 = ZN
    for (const [a, b] of PASS) {
      parede(a - z0, x, (z0 + a) / 2, rotY); parede(b - a, x, (a + b) / 2, rotY, ALT - ALT_MO, (ALT + ALT_MO) / 2)
      caixa(0.2, ALT_MO, 0.12, 0x8E9398, x + dx, ALT_MO / 2, a - 0.06); caixa(0.2, ALT_MO, 0.12, 0x8E9398, x + dx, ALT_MO / 2, b + 0.06); caixa(0.2, 0.12, b - a + 0.24, 0x8E9398, x + dx, ALT_MO + 0.06, (a + b) / 2)
      z0 = b
    }
    parede(L - z0, x, (z0 + L) / 2, rotY)
  }
  paredeComum(XE, Math.PI / 2, 0.05)
  parede(L - ZN, W, (ZN + L) / 2, -Math.PI / 2)
  parede(W - LP, (LP + W) / 2, L, Math.PI); parede(LP - XE, (XE + LP) / 2, L, Math.PI, ALT - ALT_PORTAO, (ALT + ALT_PORTAO) / 2)
  // portão de correr de alumínio: duas folhas (uma passa atrás da outra), trilho em cima
  {
    const alu = tex(256, (ctx, t) => { const gr = ctx.createLinearGradient(0, 0, t, 0); gr.addColorStop(0, '#c9ced2'); gr.addColorStop(0.5, '#e3e6e8'); gr.addColorStop(1, '#bfc4c8'); ctx.fillStyle = gr; ctx.fillRect(0, 0, t, t); ctx.fillStyle = 'rgba(90,96,102,.35)'; for (let i = 0; i < t; i += 16) ctx.fillRect(i, 0, 2, t) }, (LP - XE) / 1.2, 1)
    const folha = (LP - XE) / 2 + 0.3
    placa(alu, folha, ALT_PORTAO - 0.2, XE + folha / 2 + 0.05, (ALT_PORTAO - 0.2) / 2, L - 0.08, Math.PI)
    placa(alu, folha, ALT_PORTAO - 0.2, LP - folha / 2 - 0.05, (ALT_PORTAO - 0.2) / 2, L - 0.2, Math.PI)
    caixa(LP - XE + 0.4, 0.18, 0.3, 0x9aa0a6, (XE + LP) / 2, ALT_PORTAO - 0.1, L - 0.15)
    caixa(0.06, 0.4, 0.04, 0x6b7076, (XE + LP) / 2 - 0.4, 1.1, L - 0.24)
    rotulo(['Portão de correr'], (XE + LP) / 2, ALT_PORTAO + 0.6, L - 0.6, 3.0)
  }
  rotulo(['Sala do moinho'], (MO[0] + MO[1]) / 2, 2.9, ZN + 0.3, 2.6)
  // duas TVs na parede do corredor da esquerda
  {
    const telaTv = tex(512, (ctx, t, a) => {
      ctx.fillStyle = '#10201b'; ctx.fillRect(0, 0, t, a); ctx.fillStyle = '#e9efe9'; ctx.font = `700 34px ${FONTE}`; ctx.fillText('Produção de hoje', 26, 50)
      const v = [0.62, 0.78, 0.4, 0.92, 0.55, 0.7, 0.3, 0.85]
      v.forEach((x, i) => { ctx.fillStyle = x > 0.9 ? '#e0a21b' : '#7fb59f'; ctx.fillRect(30 + i * 58, a - 30 - x * (a - 110), 40, x * (a - 110)) })
    }, 1, 1, 288)
    for (const z of [17, 27]) {
      caixa(0.08, 0.78, 1.36, 0x111111, XE + 0.06, 2.6, z)
      placa(telaTv, 1.26, 0.7, XE + 0.105, 2.6, z, Math.PI / 2).material.emissive = new THREE.Color(0x333333)
      caixa(0.04, 0.3, 0.1, 0x333333, XE + 0.03, 3.1, z)
    }
  }
  // quatro ventiladores industriais na parede da esquerda, inclinados para baixo
  const VENT = []
  for (const z of [8.6, 21.5, 32.5, 40.0]) {
    const g = new THREE.Group(); g.position.set(XE + 0.08, 3.9, z); g.rotation.y = Math.PI / 2; g.scale.setScalar(1.45); cena.add(g)
    const t = new THREE.Group(); t.position.z = 0.3; t.rotation.x = 0.32; g.add(t)
    caixa(0.24, 0.24, 0.04, 0x2F3133, 0, 0, -0.29, t); caixa(0.07, 0.07, 0.3, 0x2F3133, 0, 0, -0.14, t)
    cil(0.15, 0.15, 0.32, 0x2F3133, 0, 0, -0.06, t, 20).rotation.x = Math.PI / 2       // motor
    const grade = mat(0x3A3D42, { metalness: 0.5, roughness: 0.4 })
    for (const [r, z2] of [[0.48, 0.17], [0.48, -0.03], [0.33, 0.17], [0.18, 0.17]]) { const a = new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 6, 40), grade); a.position.z = z2; t.add(a) }
    for (let i = 0; i < 12; i++) { const b = caixa(0.008, 0.46, 0.008, grade, Math.cos(i * Math.PI / 6) * 0.24, Math.sin(i * Math.PI / 6) * 0.24, 0.17, t, false); b.rotation.z = i * Math.PI / 6 - Math.PI / 2 }
    const hub = new THREE.Group(); hub.position.z = 0.08; t.add(hub); VENT.push(hub)
    cil(0.06, 0.06, 0.08, 0x6E7378, 0, 0, 0, hub, 16).rotation.x = Math.PI / 2
    for (let i = 0; i < 3; i++) { const pa = new THREE.Group(); pa.rotation.z = i * Math.PI * 2 / 3; hub.add(pa); const b = caixa(0.36, 0.14, 0.01, 0x8A9096, 0.24, 0, 0, pa); b.rotation.x = 0.35 }
  }
  const texJan = tex(256, janela, 1, 1, 160)
  for (let z = 3; z < L - 4; z += 6) { placa(texJan, 2.6, 1.6, XE + 0.02, 5.9, z + 3, Math.PI / 2); if (z < 30) placa(texJan, 2.6, 1.6, W - 0.02, 5.9, z + 3, -Math.PI / 2) }
  ;[5.5, 9.5, 13.5, 17.5].forEach(x => placa(texJan, 2.8, 1.5, x, 6.2, ZN + 0.02))
  // exaustores redondos na parede do fundo
  ;[6.5, 11].forEach(x => {
    const g = new THREE.Group(); g.position.set(x, 7.2, ZN + 0.15); cena.add(g)
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 32), mat(0x2b2b2b)); g.add(aro)
    for (let i = 0; i < 3; i++) { const p = caixa(0.18, 0.85, 0.03, 0x3a3a3a, 0, 0, 0, g, false); p.rotation.z = i * Math.PI / 3 * 2 }
  })
  // pilares e viga do trilho da ponte rolante
  for (let z = ZN; z <= L + 0.1; z += 6) { const zp = Math.max(ZN + 0.18, Math.min(z, L - 0.18)); caixa(0.35, ALT, 0.35, C.cinza, XE + 0.18, ALT / 2, zp); caixa(0.35, ALT, 0.35, C.cinza, W - 0.18, ALT / 2, zp) }
  caixa(0.08, 0.08, (L - ZN) * 0.9, C.amarelo, XE + 0.06, 3.4, (ZN + L) / 2) // tubo amarelo na parede (fotos)
  /* ponte rolante amarela (pórtico): pernas do chão ao teto correndo em trilhos no chão, junto às paredes,
     passando por cima de todas as injetoras para levar os moldes */
  const PONTE = { z: 6.4, zMin: ZN + 1.8, zMax: 32.6, mover: false, t0: 0 }
  {
    const zFim = 34.2 // à direita o trilho para na sala de reunião
    for (const x of [XE + 0.45, W - 0.45]) {
      caixa(0.09, 0.1, zFim - ZN - 0.3, 0x9aa0a6, x - 0.18, 0.05, (ZN + 0.3 + zFim) / 2, cena, false)
      caixa(0.09, 0.1, zFim - ZN - 0.3, 0x9aa0a6, x + 0.18, 0.05, (ZN + 0.3 + zFim) / 2, cena, false)
      for (const z of [ZN + 0.3, zFim]) caixa(0.6, 0.35, 0.2, 0x1a1a1a, x, 0.18, z)            // batentes no fim do trilho
    }
    const g = PONTE.g = new THREE.Group(); g.position.z = PONTE.z; cena.add(g)
    const AM = C.amarelo, HG = 7.45
    for (const x of [XE + 0.45, W - 0.45]) {
      caixa(0.5, 0.42, 2.8, 0xd6aa00, x, 0.33, 0, g)                                       // truque com rodas
      for (const z of [-1.0, 1.0]) { const rd = cil(0.16, 0.16, 0.42, 0x2b2b2b, x, 0.16, z, g, 16); rd.rotation.z = Math.PI / 2 }
      for (const z of [-1.0, 1.0]) caixa(0.3, HG - 0.5, 0.3, AM, x, (HG - 0.5) / 2 + 0.5, z, g)   // pernas
      caixa(0.32, 0.3, 2.3, AM, x, HG - 0.1, 0, g)
      for (const y of [1.8, 3.6, 5.4]) caixa(0.12, 0.12, 2.0, AM, x, y, 0, g)                // travessas
      const diag = Math.hypot(2.0, 1.8), ang = Math.atan2(1.8, 2.0)
      for (const y of [0.9, 2.7, 4.5]) { const dg = caixa(0.08, 0.08, diag, 0xe0b400, x, y + 0.9, 0, g); dg.rotation.x = ang }
    }
    for (let y = 0.8; y < HG - 0.6; y += 0.32) caixa(0.04, 0.04, 0.42, 0x1a1a1a, W - 0.45 - 0.2, y, -1.0, g, false)   // escada de acesso
    caixa(W - XE - 0.4, 0.7, 0.32, AM, (XE + W) / 2, HG + 0.35, -0.38, g); caixa(W - XE - 0.4, 0.7, 0.32, AM, (XE + W) / 2, HG + 0.35, 0.38, g)
    placa(texto(['Movimentação · Cap. 5t'], { larg: 1024, alt: 128, fundo: '#F2C200', borda: null, cor: '#1A1A1A', tam: 64 }), 5, 0.5, (XE + W) / 2, HG + 0.35, 0.55, 0, g)
    // talha com um molde no gancho
    const xt = W * 0.62
    caixa(1.0, 0.6, 1.1, 0xd2481f, xt, HG - 0.05, 0, g); caixa(0.7, 0.45, 0.5, 0xe9e9e4, xt + 0.85, HG, 0, g)
    for (const dx of [-0.12, 0.12]) cil(0.012, 0.012, 1.4, 0x333333, xt + dx, HG - 1.05, 0, g, 6)
    caixa(0.3, 0.22, 0.3, 0xd2481f, xt, HG - 1.85, 0, g)
    caixa(0.95, 0.75, 0.8, 0x8a9096, xt, HG - 2.4, 0, g); caixa(0.86, 0.04, 0.12, 0x2f5f9e, xt, HG - 2.02, 0, g)
  }

  /* ferramentaria aberta: mesa no fundo encostada na parede, moldes no chão, bancada na divisa com os moldes e torno no canto */
  {
    const A = AREAS, bt = noChao(A.bancadaTopo), md = noChao(A.moldes), bd = noChao(A.bancadaDir)
    const mesa = (x, z, w, d) => {
      caixa(w, 0.06, d, 0x8b6b45, x, 0.9, z)
      caixa(w - 0.1, 0.04, d - 0.1, 0x6f7479, x, 0.25, z, cena, false)
      for (const a of [-1, 1]) for (const b of [-1, 1]) caixa(0.06, 0.87, 0.06, 0x4f5459, x + a * (w / 2 - 0.06), 0.44, z + b * (d / 2 - 0.06))
    }
    const xmF = 12.9
    mesa(xmF, ZN + 0.45, 3.6, 0.8)                                       // bancada do fundo: do tamanho da bancada dos moldes, no meio da parede um pouco à direita
    for (const dx of [-1.0, 0.9]) caixa(0.25, 0.18, 0.18, 0x3b3b3b, xmF + dx, 1.02, ZN + 0.45)   // morsas
    // quadro de ferramentas na parede, acima da bancada
    const quadro = tex(512, (ctx, t, a) => {
      ctx.fillStyle = '#E9E4D8'; ctx.fillRect(0, 0, t, a); ctx.fillStyle = 'rgba(90,90,90,.35)'
      for (let x = 10; x < t; x += 18) for (let y = 10; y < a; y += 18) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill() }
      const r = sorteio(9), cores = ['#C62828', '#2F5F9E', '#3A3D42', '#8A9096', '#E0A21B']
      ctx.lineCap = 'round'
      for (let i = 0; i < 12; i++) {   // chaves
        const x = 30 + i * 26, h = 70 + i * 6; ctx.strokeStyle = '#8A9096'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x, 30 + h); ctx.stroke()
        ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, 30, 9, 0.4, Math.PI * 2 - 0.4); ctx.stroke()
      }
      for (let i = 0; i < 5; i++) {    // martelos e alicates
        const x = 360 + i * 30; ctx.strokeStyle = cores[i]; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x, 160); ctx.stroke()
        ctx.fillStyle = '#5A5F64'; ctx.fillRect(x - 14, 30, 28, 22)
      }
      for (let i = 0; i < 8; i++) {    // chaves de fenda
        const x = 40 + i * 40; ctx.fillStyle = cores[i % 5]; ctx.fillRect(x - 6, 190, 12, 40); ctx.strokeStyle = '#B9BEC2'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, 230); ctx.lineTo(x, 270); ctx.stroke()
      }
      ctx.strokeStyle = '#2B2B2B'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, t - 10, a - 10)
      for (let i = 0; i < 4; i++) { ctx.fillStyle = cores[(i + 2) % 5]; ctx.fillRect(370 + (i % 2) * 60, 190 + Math.floor(i / 2) * 45, 48, 34) }
    }, 1, 1, 300)
    placa(quadro, 2.6, 1.5, xmF, 1.95, ZN + 0.03)
    // fresadora no canto de cima à direita
    const fr = new THREE.Group(); fr.position.set(W - 0.95, 0, ZN + 0.85); cena.add(fr)
    caixa(0.9, 1.0, 0.8, 0x4d6b5a, 0, 0.5, -0.1, fr)                   // base
    caixa(0.55, 1.4, 0.5, 0x4d6b5a, 0, 1.7, -0.25, fr)                 // coluna
    caixa(0.5, 0.45, 0.85, 0x4d6b5a, 0, 2.55, 0.05, fr)               // cabeçote
    cil(0.06, 0.06, 0.35, 0x9aa0a6, 0, 2.15, 0.3, fr, 12)              // árvore
    caixa(1.2, 0.12, 0.45, 0x5a5f64, 0, 1.06, 0.25, fr)               // mesa da fresadora
    caixa(0.25, 0.14, 0.18, 0x3b3b3b, 0, 1.19, 0.25, fr)              // morsa
    for (const x of [-0.65, 0.65]) cil(0.07, 0.07, 0.05, 0x2b2b2b, x, 1.06, 0.25, fr, 12).rotation.z = Math.PI / 2
    // moldes de aço direto no chão, em fileiras
    const r = sorteio(3), cores = [0x9aa0a6, 0x7f868c, 0x8a9096, 0x6f767c]
    for (let z = md.z - md.d / 2 + 0.8; z < md.z + md.d / 2 - 0.4; z += 1.35)
      for (let x = md.x - md.w / 2 + 0.7; x < md.x + md.w / 2 - 0.6; x += 1.25) {
        if (r() < 0.15) continue
        const w = 0.7 + r() * 0.35, h = 0.45 + r() * 0.4, d = 0.6 + r() * 0.3
        caixa(w, h, d, cores[Math.floor(r() * 4)], x, h / 2, z)
        caixa(w * 0.9, 0.04, 0.12, r() > 0.5 ? 0x2f5f9e : 0xb3271f, x, h + 0.02, z)   // placa de identificação
      }
    // bancada na linha que faz divisa com os moldes
    const xb = bd.x - bd.w / 2 + 0.45
    caixa(0.8, 0.06, bd.d - 1.2, 0x8b6b45, xb, 0.9, bd.z + 0.2); caixa(0.72, 0.85, bd.d - 1.3, 0x4a6a8a, xb, 0.44, bd.z + 0.2)
    for (let z = bd.z - bd.d / 2 + 1.2; z < bd.z + bd.d / 2 - 0.4; z += 1.4) caixa(0.25, 0.18, 0.18, 0x3b3b3b, xb, 1.02, z)   // morsas
    // torno no canto de cima à direita
    const torno = new THREE.Group(); torno.position.set(W - 1.9, 0, bd.z - bd.d / 2 + 1.0); cena.add(torno)
    caixa(2.4, 0.8, 0.7, 0x4d6b5a, 0, 0.4, 0, torno)                   // gabinete
    caixa(2.3, 0.18, 0.4, 0x5a5f64, 0, 0.89, 0, torno)                 // barramento
    caixa(0.55, 0.55, 0.6, 0x4d6b5a, -0.9, 1.25, 0, torno)             // cabeçote
    const plato = cil(0.18, 0.18, 0.14, 0x9aa0a6, -0.55, 1.15, 0, torno, 20); plato.rotation.z = Math.PI / 2
    caixa(0.3, 0.35, 0.35, 0x4d6b5a, 0.85, 1.15, 0, torno)             // contraponto
    caixa(0.35, 0.2, 0.45, 0x5a5f64, 0.1, 1.08, 0.05, torno)           // carro
  }

  /* salas: embaixo refeitório e banheiro; em cima sala de reunião (vidro na frente e no lado) e sala Vaeso */
  {
    const rf = noChao(AREAS.refeitorio), bn = noChao(AREAS.banheiro)
    const x0 = rf.x - rf.w / 2, z0 = rf.z - rf.d / 2, z1 = rf.z + rf.d / 2, z2 = bn.z + bn.d / 2, PE = 3.0
    const texTij = tex(512, tijolo, 1 / 2.6, 1 / 2.6), matTij = new THREE.MeshStandardMaterial({ map: texTij, roughness: 0.9 })
    function arco(P, cx, ys, w, h, rr) {   // retângulo com o alto em arco (formato da janela)
      const R = (w * w / 4 + rr * rr) / (2 * rr), cy = ys + h + rr - R, a = Math.atan2(ys + h - cy, w / 2), f = new P()
      f.moveTo(cx - w / 2, ys); f.lineTo(cx + w / 2, ys); f.lineTo(cx + w / 2, ys + h); f.absarc(cx, cy, R, a, Math.PI - a, false); f.lineTo(cx - w / 2, ys); return f
    }
    const JW = 1.6, JH = 1.05, JR = 0.38, JY = 0.95
    function muro(comp, alt, x, y, z, rotY, janelas = []) {
      const f = new THREE.Shape(); f.moveTo(-comp / 2, 0); f.lineTo(comp / 2, 0); f.lineTo(comp / 2, alt); f.lineTo(-comp / 2, alt); f.lineTo(-comp / 2, 0)
      janelas.forEach(j => f.holes.push(arco(THREE.Path, j, JY, JW, JH, JR)))
      const geo = new THREE.ExtrudeGeometry(f, { depth: 0.14, bevelEnabled: false, curveSegments: 24 }); geo.translate(0, 0, -0.07)
      const me = new THREE.Mesh(geo, matTij); me.position.set(x, y, z); me.rotation.y = rotY; me.castShadow = me.receiveShadow = true; cena.add(me)
      janelas.forEach(j => { const jg = janelaArco(); jg.position.set(j, JY, 0); me.add(jg) })
      return me
    }
    // janela de ferro com arco em cima, raios no arco e duas folhas de básculas com vidro canelado
    const texVid = tex(128, (ctx, t) => { const r = sorteio(4); ctx.fillStyle = '#dfe8ea'; ctx.fillRect(0, 0, t, t); for (let i = 0; i < 700; i++) { ctx.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '120,140,150'},${0.25 + r() * 0.3})`; ctx.fillRect(r() * t, r() * t, 2, 2) } }, 3, 3)
    const vidJ = new THREE.MeshStandardMaterial({ map: texVid, transparent: true, opacity: 0.62, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false })
    const ferro = mat(0x2B2B2B, { roughness: 0.5, metalness: 0.4 })
    function janelaArco() {
      const g = new THREE.Group(), ba = (w, h, x, y, rz = 0, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), ferro); b.position.set(x, y, 0); b.rotation.set(rx, 0, rz); g.add(b); return b }
      const vid = new THREE.Mesh(new THREE.ShapeGeometry(arco(THREE.Shape, 0, 0, JW, JH, JR), 24), vidJ); g.add(vid)
      const aro = arco(THREE.Shape, 0, 0, JW, JH, JR); aro.holes.push(arco(THREE.Path, 0, 0.06, JW - 0.12, JH - 0.06, JR - 0.02))
      const ag = new THREE.ExtrudeGeometry(aro, { depth: 0.06, bevelEnabled: false, curveSegments: 24 }); ag.translate(0, 0, -0.03); g.add(new THREE.Mesh(ag, ferro))
      ba(JW - 0.06, 0.05, 0, JH)                                          // travessa na base do arco
      const R = (JW * JW / 4 + JR * JR) / (2 * JR), cy = JH + JR - R, a = Math.atan2(JH - cy, JW / 2)
      for (let i = 1; i <= 4; i++) { const th = a + (Math.PI - 2 * a) * i / 5, px = R * Math.cos(th), py = cy + R * Math.sin(th), d = Math.hypot(px, py - JH); ba(0.035, d, px / 2, (JH + py) / 2, Math.atan2(-px, py - JH)) }
      ba(0.05, JH, 0, JH / 2)                                             // montante do meio
      for (const sx of [-1, 1]) {
        const cx = sx * JW / 4
        ba(0.035, JH - 0.1, sx * (JW / 2 - 0.12), JH / 2); ba(0.035, JH - 0.1, sx * 0.07, JH / 2)
        for (let k = 0; k < 5; k++) ba(JW / 2 - 0.2, 0.025, cx, 0.16 + k * 0.19, 0, -0.5)   // básculas
      }
      return g
    }
    muro(z2 - z0, PE, x0, 0, (z0 + z2) / 2, Math.PI / 2)                  // parede oeste embaixo
    muro(W - x0, PE, (x0 + W) / 2, 0, z0, 0)                              // frente do refeitório
    muro(W - x0, PE, (x0 + W) / 2, 0, z1, 0)                              // divisa
    const porta = (z) => caixa(0.04, 2.1, 0.9, 0x6f5a44, x0 - 0.08, 1.05, z)
    porta(rf.z); porta(bn.z - 1.5)
    placa(texto(['Refeitório'], { cor: '#1A1A1A', borda: null, fundo: '#FFFFFF' }), 1.4, 0.44, x0 - 0.09, 2.5, rf.z, -Math.PI / 2)
    placa(texto(['Banheiro'], { cor: '#1A1A1A', borda: null, fundo: '#FFFFFF' }), 1.4, 0.44, x0 - 0.09, 2.5, bn.z - 1.5, -Math.PI / 2)
    caixa(W - x0, 0.22, z2 - z0, 0xd9d6cf, (x0 + W) / 2, PE + 0.11, (z0 + z2) / 2)   // laje
    const Y = PE + 0.22, PS = 2.8
    // sala de reunião: tijolo, com uma janela na frente (norte) e uma no lado (oeste)
    const JX = 16.9
    muro(W - x0, PS, (x0 + W) / 2, Y, z0, 0, [JX - (x0 + W) / 2])
    muro(rf.d, PS, x0, Y, rf.z, Math.PI / 2, [0])
    caixa(2.8, 0.06, 1.2, 0xffffff, rf.x + 0.3, Y + 0.75, rf.z, cena); caixa(0.12, 0.72, 0.12, 0x333333, rf.x + 0.3, Y + 0.36, rf.z)
    for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) { caixa(0.45, 0.08, 0.45, 0x222222, rf.x + 0.3 + i * 0.9, Y + 0.48, rf.z + s * 0.95); caixa(0.45, 0.5, 0.06, 0x222222, rf.x + 0.3 + i * 0.9, Y + 0.75, rf.z + s * 1.18) }
    // divisa e sala Vaeso
    muro(W - x0, PS, (x0 + W) / 2, Y, z1, 0)
    muro(bn.d, PS, x0, Y, bn.z, Math.PI / 2)
    caixa(1.6, 1.0, 0.04, 0xbfdbe4, x0 - 0.02, Y + 1.6, bn.z - 1.2).rotation.y = Math.PI / 2
    for (let i = 0; i < 3; i++) { caixa(1.6, 0.05, 0.75, 0xd9c29c, x0 + 1.6 + i * 2.0, Y + 0.74, bn.z + 1.2); caixa(0.45, 0.08, 0.45, 0x222222, x0 + 1.6 + i * 2.0, Y + 0.48, bn.z + 1.9); caixa(0.5, 0.35, 0.05, 0x1a1a1a, x0 + 1.6 + i * 2.0, Y + 0.95, bn.z + 1.0) }
    rotulo(['Sala de reunião'], rf.x + 0.6, Y + PS + 0.8, rf.z, 3.0)
    rotulo(['Sala Vaeso'], bn.x, Y + PS + 0.8, bn.z, 2.6)
    // escada ao longo da parede de baixo, subindo para a direita, e patamar com guarda-corpo amarelo
    const es = noChao(AREAS.escada), xi = es.x - es.w / 2, xf = x0 - 1.6, n = 16, passo = (xf - xi) / n, deg = Y / n
    for (let i = 0; i < n; i++) caixa(passo + 0.02, 0.06, es.d, 0x6b7076, xi + passo * (i + 0.5), deg * (i + 1) - 0.03, es.z)
    const comp = Math.hypot(xf - xi, Y), ang = Math.atan2(Y, xf - xi)
    ;[es.z - es.d / 2, es.z + es.d / 2].forEach(z => { const v = caixa(comp, 0.25, 0.06, 0x4f5459, (xi + xf) / 2, Y / 2, z); v.rotation.z = ang })
    // só corrimão, marrom, do pé da escada direto até a porta (patamar sem guarda-corpo)
    const marrom = mat(0x6B4A2E, { roughness: 0.6 }), zc = es.z - es.d / 2 + 0.03
    const cr = caixa(comp, 0.06, 0.06, marrom, (xi + xf) / 2, Y / 2 + 0.95, zc); cr.rotation.z = ang
    caixa(x0 - 0.12 - xf, 0.06, 0.06, marrom, (xf + x0 - 0.12) / 2, Y + 0.95, zc)
    for (let i = 1; i < 4; i++) { const px = xi + (xf - xi) * i / 4; cil(0.022, 0.022, 0.95, marrom, px, (px - xi) * Math.tan(ang) + 0.48, zc, cena, 8) }
    cil(0.022, 0.022, 0.95, marrom, xf + 0.8, Y + 0.48, zc, cena, 8)
    caixa(1.6, 0.18, 3.6, 0x6b7076, x0 - 0.8, Y - 0.09, L - 1.8)
    for (const [x, z] of [[x0 - 1.6, L - 3.5], [x0 - 0.1, L - 3.5]]) cil(0.07, 0.07, Y - 0.18, 0x6b7076, x, (Y - 0.18) / 2, z, cena, 8)
    // porta da sala Vaeso no alto da escada
    const zp = zc + 0.55
    caixa(0.1, 2.25, 1.12, 0x6F757B, x0 - 0.04, Y + 1.12, zp)
    caixa(0.05, 2.1, 0.92, 0xC3C7CB, x0 - 0.1, Y + 1.05, zp)
    caixa(0.06, 0.03, 0.14, 0x3A3F44, x0 - 0.15, Y + 1.0, zp + 0.3)
  }

  /* ---------- injetoras ---------- */
  // tamanho proporcional à tonelagem (raiz cúbica: a 90T é a menor, a 550T a maior); ROMI sem tonelagem fica como 220T
  const TAM = (ton) => { const k = Math.cbrt((ton || 220) / 250); return { Lm: 7.5 * k, Wm: 1.7 * k, k } }
  // 17 e ROMI com passagem para duas pessoas entre elas; 18 alinhada às fileiras, perto da parede da direita
  const AJUSTE = { 17: { z: 30.48 }, 18: { z: 28.92, x: W - 0.9 - TAM(380).Wm / 2 - 1.2 }, ROMI: { z: 40.45 } }
  /* aramados com potes herméticos, encostados na injetora, e paletes de matéria-prima (como nas fotos) */
  const grade = tex(128, (ctx, t) => { ctx.clearRect(0, 0, t, t); ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = 6; for (let i = 0; i <= t; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, t); ctx.moveTo(0, i); ctx.lineTo(t, i); ctx.stroke() } }, 3, 3)
  const matGrade = new THREE.MeshStandardMaterial({ map: grade, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.4 })
  function gaiola(x, z, pai = cena) {
    const g = new THREE.Group(); g.position.set(x, 0, z); pai.add(g)
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.0), matGrade); c.position.y = 0.7; c.castShadow = true; g.add(c)
    caixa(1.2, 0.15, 1.0, 0x8d6a42, 0, 0.08, 0, g)
    let n = 0
    for (let c = 0; c < 2; c++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) pote(0.3, 0.16, 0.36, TAMPAS[n++ % TAMPAS.length], -0.36 + i * 0.36, 0.17 + c * 0.2, -0.2 + j * 0.42, g, false)
  }
  /* pote hermético Vaeso: corpo transparente, tampa colorida com travas */
  const geos = new Map()
  const geo = (w, h, d) => { const k = `${w}|${h}|${d}`; if (!geos.has(k)) geos.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22)); return geos.get(k) }
  const vidroPote = new THREE.MeshStandardMaterial({ color: 0xeaf4f6, transparent: true, opacity: 0.45, roughness: 0.08, depthWrite: false })
  const TAMPAS = [0x375249, 0xA8D8D0, 0xB9B6AE, 0x375249, 0xEAE3D6]
  function pote(w, h, d, cor, x, y, z, pai, travas = true) {
    const gp = new THREE.Group(); gp.position.set(x, y, z); pai.add(gp)
    const b = new THREE.Mesh(geo(w, h, d), vidroPote); b.position.y = h / 2; gp.add(b)
    const t = new THREE.Mesh(geo(w * 1.05, h * 0.14, d * 1.05), mat(cor, { roughness: 0.4 })); t.position.y = h * 1.04; t.castShadow = true; gp.add(t)
    if (travas) for (const sz of [-1, 1]) caixa(w * 0.34, h * 0.26, 0.012, cor, 0, h * 0.92, sz * (d * 0.525 + 0.006), gp, false)
    return gp
  }
  function palete(x, z) {
    caixa(1.2, 0.14, 1.0, 0x9c7a4c, x, 0.07, z)
    for (let i = 0; i < 6; i++) caixa(0.55, 0.16, 0.42, 0x9b7650, x + (i % 2 ? 0.28 : -0.28), 0.22 + Math.floor(i / 2) * 0.17, z + ((i >> 1) % 2 ? 0.2 : -0.2))
  }
  const DIRS = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] }
  const maquinas = new Map()
  const vidroFrente = new THREE.MeshStandardMaterial({ color: 0xd7ecf2, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
  const vidroMaq = new THREE.MeshStandardMaterial({ color: 0x2a3640, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.75 })
  const tela = new THREE.MeshStandardMaterial({ color: 0x9cc0d4, emissive: 0x5c8aa6, emissiveIntensity: 0.6 })
  const velho = (base, sd) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.05, map: tex(256, (ctx, t) => {
    const r = sorteio(sd); ctx.fillStyle = base; ctx.fillRect(0, 0, t, t)
    for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(${r() > 0.5 ? '255,250,235' : '70,60,45'},${0.02 + r() * 0.04})`; ctx.beginPath(); ctx.ellipse(r() * t, r() * t, 10 + r() * 30, 8 + r() * 20, r() * 3, 0, 7); ctx.fill() }
    for (let i = 0; i < 70; i++) { ctx.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.2})`; ctx.lineWidth = 0.6 + r(); ctx.beginPath(); const x = r() * t, y = r() * t; ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 50, y + (r() - 0.5) * 14); ctx.stroke() }
    for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(150,150,145,${0.5 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(r() * t, r() * t, 2 + r() * 6, 1.5 + r() * 4, r() * 3, 0, 7); ctx.fill() }
    for (let i = 0; i < 6; i++) { const x = r() * t, y = r() * t, rr = 3 + r() * 9, g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(120,58,22,.5)'); g.addColorStop(1, 'rgba(120,58,22,0)'); ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2) }
    const g = ctx.createLinearGradient(0, t * 0.55, 0, t); g.addColorStop(0, 'rgba(40,35,28,0)'); g.addColorStop(1, 'rgba(40,35,28,.35)'); ctx.fillStyle = g; ctx.fillRect(0, 0, t, t)
  }, 2, 2) })
  const ROMI_V = { azul: velho('#6F8EA6', 21), bege: velho('#CBC3AC', 22), corpo: velho('#D2CAB3', 23), funil: velho('#D6CFBA', 24) }
  ROMI_V.funil.side = THREE.DoubleSide
  const texMancha = tex(256, (ctx, t) => { ctx.clearRect(0, 0, t, t); const r = sorteio(31); for (let i = 0; i < 7; i++) { const x = t * (0.3 + r() * 0.4), y = t * (0.3 + r() * 0.4), rr = t * (0.12 + r() * 0.2), g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(30,26,20,.55)'); g.addColorStop(1, 'rgba(30,26,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, t, t) } })
  texMancha.wrapS = texMancha.wrapT = THREE.ClampToEdgeWrapping
  function injetora(m) {
    const { Lm, Wm, k } = TAM(m.ton), romi = m.marca === 'Romi'
    const q0 = noChao(m.r), d = DIRS[m.molde], f = DIRS[m.frente], aj = AJUSTE[m.id] || {}
    // fileiras: as duas injetoras encostadas uma na outra na junta, sem passagem entre elas
    const p = { x: aj.x ?? (m.molde === 'l' ? J - Lm / 2 : m.molde === 'o' ? J + Lm / 2 : q0.x), z: aj.z ?? q0.z }
    const th = Math.atan2(-d[1], d[0]), lz = [Math.sin(th), Math.cos(th)]
    const s = Math.sign(lz[0] * f[0] + lz[1] * f[1]) || 1          // lado do operador no eixo z local
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = th; g.userData.maq = m.id; cena.add(g)
    const c = new THREE.Group(); c.scale.y = k; g.add(c)            // corpo: a altura também acompanha a tonelagem
    const hb = 0.85, azul = romi ? ROMI_V.azul : C.azulH, xi = -Lm / 2, xc = -Lm / 2 + 0.44 * Lm, xe = Lm / 2
    caixa(Lm + 0.06, 0.08, Wm + 0.06, 0x2a2d33, 0, 0.04, 0, c)
    caixa(Lm, hb - 0.08, Wm, azul, 0, hb / 2 + 0.04, 0, c)
    // unidade de injeção
    const li = xc - xi - 0.15
    caixa(li, 0.62, Wm * 0.62, romi ? ROMI_V.corpo : C.branco, xi + li / 2 + 0.05, hb + 0.31, 0, c)
    const canhao = cil(0.11, 0.11, (xc - xi) * 0.5, 0x9aa1a7, xc - (xc - xi) * 0.25 - 0.05, hb + 0.78, 0, c, 12); canhao.rotation.z = Math.PI / 2
    const marca = texto([romi ? 'ROMI' : 'HAITIAN'], { larg: 512, alt: 128, fundo: romi ? '#C9C1AA' : '#F0F0EC', borda: null, cor: romi ? '#33507A' : '#1E3A8A', tam: 76 })
    placa(marca, Math.min(1.0, li * 0.5), 0.25, xi + li / 2, hb + 0.38, Wm * 0.31 + 0.005, 0, c); placa(marca, Math.min(1.0, li * 0.5), 0.25, xi + li / 2, hb + 0.38, -Wm * 0.31 - 0.005, Math.PI, c)
    // funil: secador com carregador (Haitian) ou funil grande (Romi)
    const xf = xc - 0.6, yb = hb + 0.62
    if (romi) {
      const funil = cil(0.6, 0.12, 0.9, 0xe4e2dc, xf, yb + 0.55, 0, c); funil.material = ROMI_V.funil
    } else {
      cil(0.08, 0.08, 0.25, 0xcfcfca, xf, yb + 0.12, 0, c); cil(0.3, 0.06, 0.3, C.branco, xf, yb + 0.4, 0, c)
      cil(0.3, 0.3, 0.75, C.branco, xf, yb + 0.92, 0, c); cil(0.32, 0.32, 0.06, 0xdedede, xf, yb + 1.32, 0, c)
      cil(0.17, 0.17, 0.35, C.branco, xf, yb + 1.53, 0, c); cil(0.12, 0.04, 0.18, C.branco, xf, yb + 1.79, 0, c)
      const curva = new THREE.CatmullRomCurve3([new THREE.Vector3(xf, yb + 1.7, 0), new THREE.Vector3(xf - 0.2, yb + 2.0, -s * 0.3), new THREE.Vector3(xf - 0.9, yb + 1.0, -s * (Wm / 2 + 0.5)), new THREE.Vector3(xf - 1.1, 0.1, -s * (Wm / 2 + 0.7))])
      const mang = new THREE.Mesh(new THREE.TubeGeometry(curva, 24, 0.045, 8), mat(0xd8d8cf, { roughness: 0.4 })); mang.castShadow = true; c.add(mang)
    }
    // unidade de fechamento: a frente (lado do operador) é de vidro, dá para ver a injeção; as Haitian são abertas em cima
    // (a ponte rolante desce o molde por cima), a ROMI tem tampa
    const lc = xe - xc, xm = (xc + xe) / 2, corG = romi ? ROMI_V.bege : 0xF2F2EE
    for (const lado of [1, -1]) {
      const zl = lado * Wm * 0.47
      if (lado === s) {
        const v = new THREE.Mesh(new THREE.PlaneGeometry(lc - 0.08, 1.16), vidroFrente); v.position.set(xm, hb + 0.63, zl + lado * 0.012); v.rotation.y = lado > 0 ? 0 : Math.PI; c.add(v)
        caixa(lc, 0.1, 0.07, corG, xm, hb + 0.05, zl, c)
        for (const x of [xc + 0.03, xm, xe - 0.03]) caixa(0.05, 1.25, 0.07, corG, x, hb + 0.625, zl, c)
      } else {
        caixa(lc, 1.25, 0.05, corG, xm, hb + 0.625, zl, c)
        const v = new THREE.Mesh(new THREE.PlaneGeometry(lc * 0.66, 0.62), vidroMaq); v.position.set(xm, hb + 0.72, zl + lado * 0.03); v.rotation.y = lado > 0 ? 0 : Math.PI; c.add(v)
      }
      caixa(lc, 0.07, 0.09, azul, xm, hb + 1.27, zl, c)
    }
    caixa(0.05, 1.25, Wm * 0.94, corG, xe - 0.03, hb + 0.625, 0, c)
    if (romi) {
      caixa(lc, 0.06, Wm * 0.96, ROMI_V.bege, xm, hb + 1.28, 0, c)
      const mc = new THREE.Mesh(new THREE.PlaneGeometry(Lm * 0.8, Wm + 1.4), new THREE.MeshBasicMaterial({ map: texMancha, transparent: true, depthWrite: false }))
      mc.rotation.x = -Math.PI / 2; mc.position.set(xm * 0.4, 0.016, 0); g.add(mc)                  // manchas de óleo no chão
    }
    const pf = xc + 0.14, pr = xe - 0.16, pm = xc + lc * 0.5, aco = 0x56606b, meio = (pm - pf - 0.24) / 2, xp = pf + 0.12 + meio
    caixa(0.24, 1.08, Wm * 0.8, aco, pf, hb + 0.56, 0, c)                                     // placa fixa
    caixa(0.26, 1.08, Wm * 0.8, aco, pr, hb + 0.56, 0, c)                                     // placa traseira
    const cromo = mat(0xc8ccd0, { metalness: 0.7, roughness: 0.25 })
    for (const sy of [0.2, 0.95]) for (const sz of [-1, 1]) { const col = cil(0.05, 0.05, pr - pf, 0xc8ccd0, (pf + pr) / 2, hb + sy, sz * Wm * 0.3, c, 12); col.rotation.z = Math.PI / 2; col.material = cromo }
    caixa(meio, 0.78, Wm * 0.56, 0x8a9096, pf + 0.12 + meio / 2, hb + 0.5, 0, c)              // metade fixa do molde
    caixa(meio * 0.9, 0.05, Wm * 0.5, 0x2f5f9e, pf + 0.12 + meio / 2, hb + 0.915, 0, c)
    cil(0.04, 0.04, 0.16, 0xd2481f, pf + 0.12 + meio / 2, hb + 1.0, 0, c, 8)                   // olhal para a ponte
    const mov = new THREE.Group(); c.add(mov)                                                 // placa móvel com a outra metade
    caixa(0.2, 1.0, Wm * 0.76, aco, pm, hb + 0.52, 0, mov)
    caixa(meio, 0.78, Wm * 0.56, 0x7f868c, pm - 0.12 - meio / 2, hb + 0.5, 0, mov)
    caixa(meio * 0.9, 0.05, Wm * 0.5, 0x2f5f9e, pm - 0.12 - meio / 2, hb + 0.915, 0, mov)
    const peca = pote(0.2, 0.1, 0.16, TAMPAS[(m.id.length + 1) % TAMPAS.length], xp + 0.13, hb + 0.4, 0, mov); peca.visible = false
    let braco = null
    // painel de comando do lado do operador
    const yP = hb * k
    caixa(0.08, 0.7, 0.08, 0x777777, xc + 0.15, yP + 0.35, s * (Wm / 2 + 0.06), g)
    caixa(0.6, 0.46, 0.1, 0xe6e6e2, xc + 0.15, yP + 0.75, s * (Wm / 2 + 0.12), g)
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), tela); t.position.set(xc + 0.15, yP + 0.77, s * (Wm / 2 + 0.175)); t.rotation.y = s > 0 ? 0 : Math.PI; g.add(t)
    // torre de luz
    const tx = xc + 0.25, tz = -s * (Wm * 0.3)
    cil(0.02, 0.02, 0.3, 0x555555, tx, hb + 1.45, tz, c, 8)
    ;[[0xc62828, 0], [0xf2b300, 0], [0x2fbf4a, 1.4]].forEach(([cor, e], i) => cil(0.055, 0.055, 0.09, new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: e }), tx, hb + 1.65 + i * 0.095, tz, c, 12))
    // robô cartesiano: poste atrás, viga atravessando até a bancada
    if (!romi) {
      const yv = hb + 2.75, za = -s * (Wm / 2 - 0.1), zb = s * (Wm / 2 + 1.0), xr = xp + 0.25
      caixa(0.18, 1.5, 0.18, C.branco, xr, hb + 2.0, za, c)
      caixa(0.22, 0.24, Math.abs(zb - za), C.branco, xr, yv, (za + zb) / 2, c)
      caixa(0.36, 0.42, 0.36, 0xe8e8e4, xr, yv - 0.1, s * 0.3, c)
      braco = new THREE.Group(); braco.position.set(xr, yv - 0.85, s * 0.3); braco.userData.y0 = yv - 0.85; c.add(braco)
      caixa(0.1, 1.15, 0.1, 0xdadad5, 0, 0, 0, braco); caixa(0.24, 0.06, 0.18, 0x2b2b2b, 0, -0.6, 0, braco)
      caixa(0.7, 0.55, 0.5, C.branco, xe - 0.45, hb + 1.62, -s * Wm * 0.18, c)
    }
    // esteira curta e bancada do operador com os potes herméticos
    caixa(0.55, 0.1, 0.4, 0x3a3a3a, xm, 0.78, s * (Wm / 2 + 0.2), g)
    const bz = s * (Wm / 2 + 0.35 + 0.42)
    caixa(2.2, 0.05, 0.85, C.madeira, xm, 0.9, bz, g)
    caixa(2.1, 0.04, 0.75, 0x7d838a, xm, 0.25, bz, g, false)
    for (const a of [-1, 1]) for (const b of [-1, 1]) caixa(0.05, 0.88, 0.05, 0x7d838a, xm + a * 1.02, 0.44, bz + b * 0.38, g)
    caixa(0.5, 0.35, 0.4, C.kraft, xm - 0.75, 1.1, bz, g)
    const cor = TAMPAS[(m.id.length + Number(m.ton || 7)) % TAMPAS.length]
    ;[[-0.25, 0], [0.05, 0], [0.35, 0], [0.05, 0.19]].forEach(([dx, dy], i) => pote(0.24, 0.13, 0.18, i === 3 ? cor : TAMPAS[i], xm + dx, 0.925 + dy, bz - s * 0.15, g))
    pote(0.3, 0.2, 0.22, cor, xm + 0.72, 0.925, bz + s * 0.12, g)
    if (m.id !== '1' && !romi) gaiola(xi + 0.9, s * (Wm / 2 + 0.55), g)   // aramado encostado na injetora, no lado da injeção
    // marca de chão: carga e seleção
    const fw = Lm + 0.6, fd = Wm + 1.9, fzc = s * 0.55
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshBasicMaterial({ color: CORES_SIT.vazia, transparent: true, opacity: 0.45, depthWrite: false }))
    halo.rotation.x = -Math.PI / 2; halo.position.set(0, 0.012, fzc); g.add(halo)
    const moldura = new THREE.Group(); moldura.visible = false; g.add(moldura)
    const mm = new THREE.MeshBasicMaterial({ color: C.verde })
    for (const [w, dd, x, z] of [[fw + 0.24, 0.12, 0, fzc - fd / 2 - 0.06], [fw + 0.24, 0.12, 0, fzc + fd / 2 + 0.06], [0.12, fd, -fw / 2 - 0.06, fzc], [0.12, fd, fw / 2 + 0.06, fzc]]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, dd), mm); q.rotation.x = -Math.PI / 2; q.position.set(x, 0.016, z); moldura.add(q)
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); sp.scale.set(2.9, 2.9 * 160 / 512, 1); sp.position.set(p.x, 3.9 * k + 0.7, p.z); sp.renderOrder = 11; cena.add(sp)
    const n = MAQS.indexOf(m)
    maquinas.set(m.id, { m, g, halo, moldura, sp, centro: new THREE.Vector3(p.x, 1.2, p.z), frente: f, mov, braco, peca, s, Wm, Lm, xm, xc, bz, yP, abre: Math.min(0.5, pr - pm - 0.3), T: 7 + (n % 4) * 1.4, off: n * 1.9 })
  }
  MAQS.forEach(injetora)

  palete(13.0, 41.0); palete(13.0, 39.5)

  /* ---------- galpão do estoque (pedido do Chai, 04/12/2026, croqui e fotos) ----------
     À esquerda da fábrica e do mesmo tamanho; a parede comum é x = XE, com a passagem AB junto dos portões.
     Fundo: montagem. Porta-pallets na parede da esquerda, no meio e na parede da direita; aramados entre o do meio e o da direita.
     Frente à esquerda: prédio de dois andares (embaixo apoio da fábrica e banheiro; em cima escritório com banheiro no canto),
     escada junto da parede da frente. Três passagens para a fábrica: no fundo, no meio e junto dos portões. Frente à direita: expedição e o portão, perto da parede comum. */
  const XS = XE - (W - XE)
  const antesEst = new Set(cena.children)
  {
    const gC = new Map()
    const bloco = (w, h, d, m, x, y, z, sombra = false, pai = cena) => {
      const k = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`
      if (!gC.has(k)) gC.set(k, new THREE.BoxGeometry(w, h, d))
      const me = new THREE.Mesh(gC.get(k), typeof m === 'number' ? mat(m) : m); me.position.set(x, y, z); me.castShadow = sombra; me.receiveShadow = true; pai.add(me); return me
    }
    const r = sorteio(17)
    const XO = -9.6, ZO = 32.0, ZB = 43.5            // prédio: x de XS a XO, z de ZO a L; banheiro de baixo de ZB a L
    const ZM = 8.0, ZR = [8.8, 27.0]                  // montagem até ZM; porta-pallets e aramados de ZR[0] a ZR[1]
    const RK = { esq: [XS + 0.4, XS + 1.6], meio: [-11.55, -8.95], aram: [-5.35, -2.95], dir: [0.45, 1.6] }
    const PT = [-4.6, 0.4], CZ = [27.6, 30.6], FA = [-4.2, -1.4]   // portão, corredor de cruzamento e corredor do portão

    /* piso, corredores azuis e montagem */
    const chaoE = new THREE.Mesh(new THREE.PlaneGeometry(XE - XS, L - ZN), new THREE.MeshStandardMaterial({ map: tex(512, piso, (XE - XS) / 6, (L - ZN) / 6), roughness: 0.55 }))
    chaoE.rotation.x = -Math.PI / 2; chaoE.position.set((XS + XE) / 2, 0, (ZN + L) / 2); chaoE.receiveShadow = true; cena.add(chaoE)
    corredor(RK.esq[1], ZM, RK.meio[0], ZO - 0.2, [[CZ[0], CZ[1], 1]])
    corredor(RK.meio[1], ZM, RK.aram[0], CZ[1], [[CZ[0], CZ[1], 0], [CZ[0], CZ[1], 1]])
    corredor(RK.aram[1], PASS[0][0], RK.dir[0], CZ[1], [[CZ[0], CZ[1], 0], [CZ[0], CZ[1], 1], [PASS[0][0], PASS[0][1], 1]])
    corredor(RK.dir[0], PASS[0][0], XE, PASS[0][1])                      // até a passagem do fundo
    corredor(RK.meio[0], CZ[0], RK.dir[0], CZ[1], [[RK.meio[1], RK.aram[0], 0], [RK.aram[1], RK.dir[0], 0], [FA[0], FA[1], 1]])
    corredor(FA[0], CZ[1], FA[1], L, [[PASS[1][0], PASS[1][1], 1], [AB[0], AB[1], 1]])
    corredor(FA[1], PASS[1][0], XE, PASS[1][1])                           // até a passagem do meio
    corredor(FA[1], AB[0], XE, AB[1])                                     // do corredor do portão até a passagem para a fábrica
    pintura(XS, ZN, XE, ZM, 0xC3C7CA, 0.003)

    /* paredes, pilares, janelas e portão */
    parede(L - ZN, XS, (ZN + L) / 2, Math.PI / 2)
    parede(XE - XS, (XS + XE) / 2, ZN, 0)
    parede(PT[0] - XS, (XS + PT[0]) / 2, L, Math.PI); parede(XE - PT[1], (PT[1] + XE) / 2, L, Math.PI)
    parede(PT[1] - PT[0], (PT[0] + PT[1]) / 2, L, Math.PI, ALT - ALT_PORTAO, (ALT + ALT_PORTAO) / 2)
    // parede comum vista do estoque, com a passagem aberta para a fábrica
    paredeComum(XE - 0.01, -Math.PI / 2, -0.06)
    for (const [a, b] of PASS.slice(0, 2)) rotulo(['Passagem para a fábrica'], XE - 0.6, ALT_MO + 0.7, (a + b) / 2, 3.2)
    rotulo(['Passagem para a fábrica'], XE - 0.6, ALT_MO + 0.7, (AB[0] + AB[1]) / 2, 3.2)
    for (let z = ZN; z <= L + 0.1; z += 6) { const zp = Math.max(ZN + 0.18, Math.min(z, L - 0.18)); caixa(0.35, ALT, 0.35, C.cinza, XS + 0.18, ALT / 2, zp); caixa(0.35, ALT, 0.35, C.cinza, XE - 0.18, ALT / 2, zp) }
    for (let z = 3; z < 26; z += 6) placa(texJan, 2.6, 1.6, XS + 0.02, 6.6, z + 3, Math.PI / 2)
    ;[-14, -9, -4].forEach(x => placa(texJan, 2.8, 1.5, x, 6.4, ZN + 0.02))
    {
      const alu = tex(256, (ctx, t) => { const gr = ctx.createLinearGradient(0, 0, t, 0); gr.addColorStop(0, '#c9ced2'); gr.addColorStop(0.5, '#e3e6e8'); gr.addColorStop(1, '#bfc4c8'); ctx.fillStyle = gr; ctx.fillRect(0, 0, t, t); ctx.fillStyle = 'rgba(90,96,102,.35)'; for (let i = 0; i < t; i += 16) ctx.fillRect(i, 0, 2, t) }, 2.5, 1)
      const lp = PT[1] - PT[0], folha = lp / 2 + 0.3
      // portão aberto (fotos): as duas folhas correram para a esquerda, junto da parede
      placa(alu, folha, ALT_PORTAO - 0.2, PT[0] - folha / 2 + 0.2, (ALT_PORTAO - 0.2) / 2, L - 0.1, Math.PI)
      placa(alu, folha, ALT_PORTAO - 0.2, PT[0] - folha / 2 - 0.1, (ALT_PORTAO - 0.2) / 2, L - 0.22, Math.PI)
      caixa(lp + folha + 0.6, 0.18, 0.3, 0x9aa0a6, (PT[0] - folha + PT[1]) / 2, ALT_PORTAO - 0.1, L - 0.16)
      const fora = new THREE.Mesh(new THREE.PlaneGeometry(lp + 3, 7), mat(0x9CA2A6, { roughness: 0.3 })); fora.rotation.x = -Math.PI / 2; fora.position.set((PT[0] + PT[1]) / 2, 0.001, L + 3.5); cena.add(fora)
      placa(texto(['SAÍDA'], { fundo: '#1E7A3C', borda: null, cor: '#FFFFFF', tam: 90 }), 0.95, 0.3, (PT[0] + PT[1]) / 2, ALT_PORTAO + 0.45, L - 0.05, Math.PI)
      rotulo(['Portão do estoque'], (PT[0] + PT[1]) / 2, ALT_PORTAO + 1.2, L - 0.6, 3.0)
    }

    /* cargas: palete com caixas PKS, fardos Vaeso com filme, sacos de matéria-prima */
    const texCx = tex(256, (ctx, t) => {
      ctx.fillStyle = '#C9A06E'; ctx.fillRect(0, 0, t, t); ctx.strokeStyle = 'rgba(95,62,30,.55)'; ctx.lineWidth = 3
      for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * t / 2, 0); ctx.lineTo(i * t / 2, t); ctx.stroke() }
      for (let j = 0; j <= 3; j++) { ctx.beginPath(); ctx.moveTo(0, j * t / 3); ctx.lineTo(t, j * t / 3); ctx.stroke() }
      ctx.fillStyle = '#C8312B'; for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) ctx.fillRect(i * t / 2 + 14, j * t / 3 + 16, 26, 10)
    })
    const texVa = tex(256, (ctx, t) => {
      ctx.fillStyle = '#D7C6A4'; ctx.fillRect(0, 0, t, t); ctx.strokeStyle = 'rgba(110,90,60,.45)'; ctx.lineWidth = 3
      for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * t / 2, 0); ctx.lineTo(i * t / 2, t); ctx.stroke() }
      for (let j = 0; j <= 4; j++) { ctx.beginPath(); ctx.moveTo(0, j * t / 4); ctx.lineTo(t, j * t / 4); ctx.stroke() }
      ctx.fillStyle = '#3B4A52'; for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) ctx.fillRect(i * t / 2 + 20, j * t / 4 + 24, 40, 8)
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, t, t)
    })
    const texPap = tex(256, (ctx, t) => { ctx.fillStyle = '#B8966A'; ctx.fillRect(0, 0, t, t); for (let y = 0; y < t; y += 4) { ctx.fillStyle = `rgba(80,55,30,${0.18 + (y % 12 ? 0 : 0.2)})`; ctx.fillRect(0, y, t, 1) } })
    const mCx = new THREE.MeshStandardMaterial({ map: texCx, roughness: 0.85 })
    const mVa = new THREE.MeshStandardMaterial({ map: texVa, roughness: 0.22, metalness: 0.05 })
    const mPap = new THREE.MeshStandardMaterial({ map: texPap, roughness: 0.95 })
    const mSaco = mat(0xECECE6, { roughness: 0.95 }), mAkro = mat(0x7FA6D6, { roughness: 0.9 })
    function carga(x, y, z, w, d) {
      bloco(w, 0.14, d, 0x9C7A4C, x, y + 0.07, z)
      const t = r(); if (t < 0.08) return
      const h = 0.9 + Math.floor(r() * 5) * 0.1, m = t < 0.5 ? mCx : t < 0.72 ? mVa : t < 0.88 ? mSaco : mAkro
      bloco(w * 0.96, h, d * 0.96, m, x, y + 0.14 + h / 2, z)
    }

    /* porta-pallets: montantes azuis, longarinas laranja, 4 níveis (chão e 3 de longarina) */
    const AZ = mat(0x2456A6, { metalness: 0.3, roughness: 0.5 }), LJ = mat(0xE2621B, { metalness: 0.2, roughness: 0.5 })
    const NIV = [1.75, 3.35, 4.95], HR = 6.4, BAIA = 2.7
    function portaPallet([x0, x1], z0, z1) {
      const n = Math.max(1, Math.round((z1 - z0) / BAIA)), b = (z1 - z0) / n, dupla = x1 - x0 > 2
      const fil = dupla ? [[x0, (x0 + x1) / 2], [(x0 + x1) / 2, x1]] : [[x0, x1]]
      for (const [a, c] of fil) {
        const xm = (a + c) / 2, w = Math.min(1.2, c - a - 0.14)
        for (let i = 0; i <= n; i++) for (const x of [a + 0.06, c - 0.06]) bloco(0.09, HR, 0.09, AZ, x, HR / 2, z0 + i * b, true)
        for (let i = 0; i < n; i++) for (const y of [0.5, 3.0, 5.6]) for (const x of [a + 0.06, c - 0.06]) bloco(0.05, 0.05, b, AZ, x, y, z0 + (i + 0.5) * b)
        for (const y of NIV) for (const x of [a + 0.06, c - 0.06]) bloco(0.07, 0.12, z1 - z0, LJ, x, y, (z0 + z1) / 2)
        for (let i = 0; i < n; i++) for (const y of [0, ...NIV.map(v => v + 0.06)]) for (const s of [-1, 1]) carga(xm, y, z0 + (i + 0.5) * b + s * b / 4, w, Math.min(1.05, b / 2 - 0.15))
      }
    }
    portaPallet(RK.esq, ZR[0], 31.0); portaPallet(RK.meio, ZR[0], ZR[1]); portaPallet(RK.dir, ZR[0], ZR[1])
    rotulo(['Porta-pallet'], (RK.esq[0] + RK.esq[1]) / 2 + 0.4, HR + 1.0, 19, 2.6)
    rotulo(['Porta-pallet'], (RK.meio[0] + RK.meio[1]) / 2, HR + 1.0, 17.5, 2.6)
    rotulo(['Porta-pallet'], (RK.dir[0] + RK.dir[1]) / 2 - 0.3, HR + 1.0, 17.5, 2.6)

    /* aramados empilhados com a produção em sacos (vermelho, branco, verde-água, rosa) */
    const CORES_A = [0xC8312B, 0xC8312B, 0xC8312B, 0xE9E9E4, 0x9CCBC3, 0xE3AFA9, 0xAFC0D2]
    const aramado = (x, z, y, cor) => { bloco(1.2, 0.14, 1.0, 0x8D6A42, x, y + 0.07, z); bloco(1.08, 0.92, 0.88, mat(cor, { roughness: 0.6 }), x, y + 0.62, z); bloco(1.2, 1.1, 1.0, matGrade, x, y + 0.7, z) }
    for (const x of [(RK.aram[0] * 3 + RK.aram[1]) / 4, (RK.aram[0] + RK.aram[1] * 3) / 4])
      for (let z = ZR[0] + 0.55; z < ZR[1]; z += 1.08) { const alt = 3 + (r() < 0.45 ? 1 : 0); for (let k = 0; k < alt; k++) if (!(k === alt - 1 && r() < 0.15)) aramado(x, z, k * 1.25, CORES_A[Math.floor(r() * CORES_A.length)]) }
    rotulo(['Aramados'], (RK.aram[0] + RK.aram[1]) / 2, 6.2, 17.5, 2.4)
    // caixas plásticas empilhadas (azul, verde e vermelha) na ponta dos aramados
    for (let i = 0; i < 6; i++) { const x = -8.3 + (i % 3) * 0.6, z = 31.4 + Math.floor(i / 3) * 0.42, cor = [0x2456A6, 0x2E7D4F, 0x2456A6, 0xA8332A, 0x2E7D4F, 0x2456A6][i]; for (let k = 0; k < 5; k++) bloco(0.55, 0.3, 0.38, cor, x, 0.15 + k * 0.31, z) }

    /* montagem no fundo: bancadas com máquinas, estantes e sacos de material colorido */
    {
      const mesa = (x, z, w, d) => { bloco(w, 0.05, d, 0x8b8f93, x, 0.88, z); for (const a of [-1, 1]) for (const b of [-1, 1]) bloco(0.05, 0.86, 0.05, 0x5a5f64, x + a * (w / 2 - 0.05), 0.43, z + b * (d / 2 - 0.05)) }
      for (const [x, z] of [[-6.0, 3.9], [-4.1, 3.9], [-5.0, 6.1]]) {
        mesa(x, z, 1.6, 0.8)
        for (const a of [-1, 1]) for (const b of [-1, 1]) bloco(0.04, 1.4, 0.04, 0xB9BEC2, x + a * 0.7, 1.6, z + b * 0.32)   // quadro de alumínio
        bloco(1.45, 0.04, 0.68, 0xB9BEC2, x, 2.3, z); bloco(0.3, 0.5, 0.3, 0x3A3D42, x, 1.15, z); bloco(0.5, 0.2, 0.4, 0x1E1E1E, x - 0.4, 1.0, z)
        bloco(0.45, 0.06, 0.45, 0x2456A6, x, 0.5, z + 0.75); bloco(0.45, 0.45, 0.06, 0x2456A6, x, 0.8, z + 0.98)   // cadeira
      }
      // estantes laranja e azul na parede do fundo, com caixas e rolos
      for (const [x0, x1] of [[-15.9, -12.0], [-11.8, -7.9]]) {
        const zc = ZN + 0.45, w = x1 - x0
        for (const x of [x0, x1]) bloco(0.07, 2.6, 0.07, AZ, x, 1.3, zc)
        for (const y of [0.4, 1.1, 1.8, 2.5]) { bloco(w, 0.06, 0.7, LJ, (x0 + x1) / 2, y, zc); for (let i = 0; i < Math.floor(w / 0.5); i++) if (r() > 0.25) { const hh = 0.25 + r() * 0.25; bloco(0.42, hh, 0.5, r() > 0.5 ? mCx : mat(0x9AA0A6), x0 + 0.3 + i * 0.5, y + 0.03 + hh / 2, zc) } }
      }
      // sacos de material colorido (rosa, amarelo, verde-água) em paletes
      const CORES_S = [0xE8B4B8, 0xF2E6A6, 0x7FCBC0, 0xB8C7E6, 0xE8B4B8]
      for (let i = 0; i < 5; i++) {
        const x = -15.3 + i * 1.35, z = 6.6
        bloco(1.2, 0.14, 1.0, 0x9C7A4C, x, 0.07, z)
        for (let k = 0; k < 4; k++) { const s = bloco(1.1, 0.2, 0.62, mat(CORES_S[(i + k) % CORES_S.length], { roughness: 0.75 }), x, 0.24 + k * 0.21, z + (k % 2 ? 0.18 : -0.18)); s.rotation.y = (r() - 0.5) * 0.15 }
      }
      rotulo(['Montagem'], -8.5, 3.6, 5, 3.0)
    }

    /* expedição na frente: paletes Vaeso com filme, pilhas de papelão, caixas PKS e a empilhadeira */
    {
      for (const x of [-0.6, 0.75]) for (let z = 32.6; z < 41.5; z += 1.15) { if (z + 0.6 > PASS[1][0] && z - 0.6 < PASS[1][1]) continue; bloco(1.2, 0.14, 1.0, 0x9C7A4C, x, 0.07, z); const h = 1.4 + Math.floor(r() * 3) * 0.2; bloco(1.16, h, 0.98, mVa, x, 0.14 + h / 2, z) }
      for (const [x, z, h] of [[-7.6, 33.2, 2.2], [-6.2, 33.2, 1.8], [-4.9, 33.4, 2.4], [-7.6, 34.8, 1.6], [-6.2, 34.9, 2.3], [-4.9, 35.1, 2.0], [-7.6, 36.4, 2.5], [-6.0, 36.6, 1.4]]) {
        bloco(1.25, 0.14, 1.15, 0x9C7A4C, x, 0.07, z); bloco(1.25, h, 1.15, mPap, x, 0.14 + h / 2, z)
      }
      for (let i = 0; i < 14; i++) { const x = -7.9 + (i % 4) * 0.62 + (r() - 0.5) * 0.1, z = 38.6 + Math.floor(i / 4) * 0.5, y = (i % 3) * 0.42; const c = bloco(0.6, 0.4, 0.45, mCx, x, 0.2 + y, z); c.rotation.y = (r() - 0.5) * 0.3 }
      for (let i = 0; i < 10; i++) { const x = -7.9 + (i % 3) * 0.62, z = 43.2 + Math.floor(i / 3) * 0.5; for (let k = 0; k < 3; k++) bloco(0.6, 0.4, 0.45, mCx, x, 0.2 + k * 0.41, z) }
      // empilhadeira patolada (STILL): corpo laranja e cinza, mastro e garfos
      const em = new THREE.Group(); em.position.set(-5.4, 0, 43.6); em.rotation.y = 0.2; cena.add(em)
      caixa(0.8, 0.95, 0.75, 0xE2621B, 0, 0.55, 0.45, em); caixa(0.82, 0.12, 0.77, 0x3A3D42, 0, 1.08, 0.45, em)
      caixa(0.86, 0.12, 0.25, 0x2B2B2B, 0, 0.06, 0.45, em)
      for (const x of [-0.3, 0.3]) caixa(0.08, 2.2, 0.1, 0x2B2B2B, x, 1.2, 0.0, em)
      caixa(0.7, 0.08, 0.1, 0x2B2B2B, 0, 2.28, 0.0, em); caixa(0.68, 0.5, 0.06, 0x2B2B2B, 0, 0.45, -0.1, em)
      for (const x of [-0.22, 0.22]) caixa(0.12, 0.05, 1.1, 0x3A3D42, x, 0.1, -0.65, em)
      caixa(0.06, 0.9, 0.06, 0x2B2B2B, 0, 1.4, 0.95, em); caixa(0.4, 0.06, 0.12, 0x2B2B2B, 0, 1.85, 0.95, em)
      rotulo(['Expedição'], -2.8, 3.4, 39, 2.8)
    }

    /* prédio: embaixo apoio da fábrica e banheiro, em cima escritório; tijolo com quadro de concreto cinza (fotos) */
    {
      const PE = 3.0, Y = PE + 0.22, PS = 2.8, CINZA = 0x8C8F8E
      const muroT = (comp, x, z, rotY, alt, y) => { const m = parede(comp, x, z, rotY, alt, y); m.material.side = THREE.DoubleSide; m.material.needsUpdate = true; return m }
      const wN = XO - XS, wE = L - ZO, xN = (XS + XO) / 2, zE = (ZO + L) / 2
      muroT(wN, xN, ZO, 0, PE, PE / 2); muroT(wE, XO, zE, Math.PI / 2, PE, PE / 2); muroT(wN, xN, ZB, 0, PE, PE / 2)
      bloco(wN, 0.22, wE, 0xd9d6cf, xN, PE + 0.11, zE, true)                                       // laje
      muroT(wN, xN, ZO, 0, PS, Y + PS / 2); muroT(wE, XO, zE, Math.PI / 2, PS, Y + PS / 2)
      // quadro de concreto: cintas na laje e no alto, pilares nos cantos e no meio
      for (const y of [PE + 0.05, Y + PS - 0.1]) { bloco(wN + 0.3, 0.32, 0.22, CINZA, xN, y, ZO - 0.02); bloco(0.22, 0.32, wE, CINZA, XO + 0.02, y, zE) }
      for (const [x, z] of [[XO + 0.02, ZO - 0.02], [XO + 0.02, 43.9], [XS + wN / 2, ZO - 0.02]]) bloco(0.26, Y + PS, 0.26, CINZA, x, (Y + PS) / 2, z)
      // janelas com grade (fotos)
      const texGr = tex(256, (ctx, t, a) => { ctx.fillStyle = '#7d8286'; ctx.fillRect(0, 0, t, a); ctx.fillStyle = '#cfe0e6'; ctx.fillRect(12, 12, t - 24, a - 24); ctx.fillStyle = '#f2f2ee'; for (let y = 26; y < a - 14; y += 22) ctx.fillRect(12, y, t - 24, 7); ctx.fillRect(t / 2 - 4, 12, 8, a - 24) }, 1, 1, 160)
      const jan = (x, y, z, rotY, w = 1.8, h = 1.1) => { placa(texGr, w, h, x, y, z, rotY); bloco(w + 0.16, h + 0.16, 0.06, CINZA, x - Math.sin(rotY) * 0.04, y, z - Math.cos(rotY) * 0.04).rotation.y = rotY }
      jan(xN + 1.2, 1.7, ZO - 0.06, Math.PI)
      jan(xN - 1.4, Y + 1.5, ZO - 0.06, Math.PI); jan(xN + 1.6, Y + 1.5, ZO - 0.06, Math.PI)
      for (const z of [37.0, 41.0]) jan(XO + 0.06, 1.7, z, Math.PI / 2, 1.6, 0.9)
      for (const z of [34.4, 38.6, 42.6]) jan(XO + 0.06, Y + 1.5, z, Math.PI / 2)
      // portas: apoio na frente do prédio, banheiro na lateral, escritório no alto da escada
      const porta = (x, y, z, rotY) => { const sx = Math.sin(rotY), sz = Math.cos(rotY); bloco(1.05, 2.2, 0.04, 0x6F757B, x + sx * 0.02, y + 1.1, z + sz * 0.02).rotation.y = rotY; bloco(0.9, 2.1, 0.04, 0xC3C7CB, x + sx * 0.06, y + 1.05, z + sz * 0.06).rotation.y = rotY }
      porta(xN - 1.6, 0, ZO, Math.PI); porta(XO, 0, 45.6, Math.PI / 2); porta(XO, Y, L - 0.95, Math.PI / 2)
      placa(texto(['Expedição'], { cor: '#1A1A1A', borda: '#9AA0A6', fundo: '#FFFFFF', tam: 60 }), 0.8, 0.26, xN + 1.2, 2.55, ZO - 0.07, Math.PI)
      placa(texto(['Banheiro'], { cor: '#1A1A1A', borda: null, fundo: '#FFFFFF' }), 1.0, 0.32, XO + 0.07, 2.45, 45.6, Math.PI / 2)
      rotulo(['Apoio fábrica'], xN, 2.2, ZO - 0.6, 2.6)
      rotulo(['Banheiro'], XO + 0.8, 2.6, 44.9, 2.0)
      // escada junto da parede da frente (Chai, 04/12/2026): do chão, perto do portão, subindo para a esquerda até o patamar da porta do escritório
      const zs = L - 0.85, xt = XO + 1.2, xf = xt + 3.6, n = 15, ps = (xf - xt) / n, dg = Y / n
      for (let i = 0; i < n; i++) bloco(ps + 0.02, 0.06, 1.0, 0x6b7076, xf - ps * (i + 0.5), dg * (i + 1) - 0.03, zs)
      const comp = Math.hypot(xf - xt, Y), ang = Math.atan2(Y, xf - xt)
      for (const z of [zs - 0.52, zs + 0.52]) { const v = bloco(comp, 0.25, 0.06, 0x4f5459, (xt + xf) / 2, Y / 2, z); v.rotation.z = -ang }
      const cr = bloco(comp, 0.05, 0.05, 0x8E9398, (xt + xf) / 2, Y / 2 + 0.95, zs - 0.52); cr.rotation.z = -ang
      for (let i = 1; i < 4; i++) { const x = xf - (xf - xt) * i / 4; cil(0.02, 0.02, 0.95, 0x8E9398, x, (xf - x) * Math.tan(ang) + 0.48, zs - 0.52, cena, 8) }
      bloco(1.2, 0.18, 1.3, 0x6b7076, XO + 0.6, Y - 0.09, zs, true)                                     // patamar
      bloco(1.2, 0.05, 0.05, 0x8E9398, XO + 0.6, Y + 0.95, zs - 0.62)
      for (const z of [zs - 0.6, zs + 0.55]) cil(0.035, 0.035, Y - 0.18, 0x6b7076, XO + 1.15, (Y - 0.18) / 2, z, cena, 8)
      // escritório: mesas com computador e cadeiras; banheiro no canto de baixo à esquerda
      for (const [x, z] of [[-15.0, 34.0], [-12.3, 34.0], [-15.0, 37.3], [-12.3, 37.3], [-15.0, 40.6], [-12.3, 40.6]]) {
        bloco(1.5, 0.05, 0.75, 0xEDEBE6, x, Y + 0.74, z)
        for (const a of [-1, 1]) bloco(0.05, 0.72, 0.7, 0x3A3D42, x + a * 0.7, Y + 0.37, z)
        bloco(0.55, 0.34, 0.04, 0x111111, x, Y + 1.02, z - 0.25); bloco(0.12, 0.14, 0.12, 0x333333, x, Y + 0.83, z - 0.25)
        bloco(0.48, 0.07, 0.48, 0x222222, x, Y + 0.48, z + 0.62); bloco(0.48, 0.5, 0.06, 0x222222, x, Y + 0.76, z + 0.86)
      }
      bloco(0.5, 1.9, 2.4, 0x8E9398, XO - 0.3, Y + 0.95, 35.2)                                          // armário
      const bw = 2.4, bz = 2.6
      muroT(bw, XS + bw / 2, L - bz, 0, PS, Y + PS / 2); muroT(bz, XS + bw, L - bz / 2, Math.PI / 2, PS, Y + PS / 2)
      caixa(0.04, 2.0, 0.8, 0xC3C7CB, XS + bw + 0.03, Y + 1.0, L - bz + 0.9)
      cil(0.18, 0.15, 0.42, 0xF4F4F2, XS + 0.5, Y + 0.21, L - 0.6, cena, 16); bloco(0.42, 0.45, 0.18, 0xF4F4F2, XS + 0.5, Y + 0.45, L - 0.15)
      bloco(0.5, 0.15, 0.4, 0xF4F4F2, XS + 1.6, Y + 0.85, L - 0.25)
      rotulo(['Escritório'], xN, Y + PS + 0.9, 38.5, 3.0)
      rotulo(['Banheiro'], XS + bw / 2, Y + PS + 0.4, L - bz / 2, 1.8)
    }
  }
  const EST = new THREE.Group(); EST.name = 'estoque'
  for (const o of [...cena.children]) if (!antesEst.has(o)) EST.add(o)
  cena.add(EST)

  /* ---------- carga, nomes e escolha ---------- */
  // carga[id] = { pct, faixa ('ok'|'atencao'|'acima'|'vazia'|'fora'), livre (h), moldes } do plano do orçamento (mês ou ano escolhido)
  let carga = {}, mostrarCarga = false, mostrarNomes = true, escolhida = null
  function pintar() {
    for (const [id, q] of maquinas) {
      const k = carga[id] || { faixa: 'fora' }
      const cor = CORES_SIT[k.faixa] ?? CORES_SIT.vazia
      q.halo.material.color.setHex(cor); q.halo.visible = mostrarCarga
      const linhas = [{ t: q.m.nome, tam: 64 }]
      if (mostrarCarga) {
        if (k.faixa === 'fora') linhas.push({ t: 'Fora do plano', tam: 38, peso: 500, cor: '#5c5a54' }, { t: 'sem cadastro de injetora', tam: 34, peso: 700, cor: '#7d7a72' })
        else linhas.push({ t: `${nf(k.pct * 100)}% · livre ${h(k.livre)}`, tam: 38, peso: 500, cor: '#5c5a54' }, { t: k.moldes ? `${k.moldes} molde${k.moldes > 1 ? 's' : ''}` : 'Sem molde no plano', tam: 34, peso: 700, cor: k.faixa === 'acima' ? '#b3261e' : '#375249' })
      } else linhas.push({ t: q.m.marca, tam: 40, peso: 500, cor: '#5c5a54' })
      if (q.sp.material.map) q.sp.material.map.dispose()
      q.asp = (mostrarCarga ? 200 : 160) / 512
      q.sp.material.map = texto(linhas, { alt: mostrarCarga ? 200 : 160, borda: mostrarCarga ? '#' + cor.toString(16).padStart(6, '0') : '#375249' }); q.sp.material.needsUpdate = true
      q.sp.visible = mostrarNomes
      q.moldura.visible = id === escolhida
    }
    rotulos.forEach(r => { r.visible = mostrarNomes })
  }

  /* ---------- câmeras: as mesmas posições das fotos ---------- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const VISTAS = {
    geral: () => [V(-10, 30, L + 16), V(W / 2, 0, L / 2 - 2)],
    inteiro: () => [V(XS - 4, 38, L + 21), V((XS + W) / 2, 0, L / 2)],
    estoque: () => [V(XE + 12, 27, L + 14), V((XS + XE) / 2 - 1, 0, L / 2 + 1)],
    reuniao: () => [V(16.9, 4.75, 34.2), V(8, 1.2, 12)],
    escada: () => [V(12.2, 3.7, 46.5), V(10.5, 0.8, 22)],
    ferramentaria: () => [V(10.5, 8.5, 17), V(10.5, 0.4, 3.5)],
    topo: () => [V(W / 2, 62, L / 2 + 0.01), V(W / 2, 0, L / 2)],
  }
  let voo = null
  function voar(pos, alvo, ms = 1100) { voo = { de: camera.position.clone(), para: pos, ade: ctl.target.clone(), apara: alvo, t0: performance.now(), ms } }
  // Injetora escolhida (Chai, 03/12/2026): a câmera fica onde está; o resto da fábrica escurece e um foco de luz fica sobre a escolhida
  const foco = new THREE.SpotLight(0xffffff, 0, 0, Math.PI / 7, 0.45, 0)
  foco.castShadow = false; cena.add(foco, foco.target)
  const LUZ = { hemi: hemi.intensity, sol: sol.intensity }
  function destacar() {
    const q = escolhida ? maquinas.get(escolhida) : null
    hemi.intensity = q ? LUZ.hemi * 0.3 : LUZ.hemi
    sol.intensity = q ? LUZ.sol * 0.3 : LUZ.sol
    fundoCor()
    if (q) cena.background.lerp(new THREE.Color(0x1a1a1a), 0.55)
    foco.intensity = q ? 5.5 : 0
    if (q) { foco.position.copy(q.centro).add(V(0, 9, 0)); foco.target.position.copy(q.centro) }
    for (const [id, x] of maquinas) {
      const apagada = q && id !== escolhida
      x.halo.material.opacity = apagada ? 0.15 : 0.45
      x.sp.material.opacity = apagada ? 0.4 : 1
    }
    rotulos.forEach(r => { r.material.opacity = q ? 0.35 : 1 })
  }
  { const [p, a] = VISTAS.inteiro(); camera.position.copy(p); ctl.target.copy(a) }

  /* clique numa máquina */
  const raio = new THREE.Raycaster(), pt = new THREE.Vector2()
  let baixo = null
  renderer.domElement.addEventListener('pointerdown', e => { baixo = [e.clientX, e.clientY] })
  function acharMaq(e) {
    const r = renderer.domElement.getBoundingClientRect()
    pt.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); raio.setFromCamera(pt, camera)
    if (FAB && !FAB.visible) return null
    const alvos = [...maquinas.values()].map(q => q.g)
    for (const hit of raio.intersectObjects(alvos, true)) { let o = hit.object; while (o && !o.userData.maq) o = o.parent; if (o && o.userData.maq) return o.userData.maq }
    return null
  }
  renderer.domElement.addEventListener('pointerup', e => {
    if (!baixo || Math.hypot(e.clientX - baixo[0], e.clientY - baixo[1]) > 5) return
    const id = acharMaq(e); escolher(id); opcoes.aoEscolher?.(id)
  })
  renderer.domElement.addEventListener('pointermove', e => { if (e.buttons) return; renderer.domElement.style.cursor = acharMaq(e) ? 'pointer' : 'grab' })

  /* teclado: setas (ou W A S D) andam para frente, para trás e para os lados; + e − aproximam e afastam */
  const teclas = new Set()
  const TECLA = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 't', KeyS: 't', ArrowLeft: 'e', KeyA: 'e', ArrowRight: 'd', KeyD: 'd' }
  function zoom(fator) {
    const off = camera.position.clone().sub(ctl.target), dist = Math.min(ctl.maxDistance, Math.max(ctl.minDistance, off.length() * fator))
    voar(ctl.target.clone().add(off.setLength(dist)), ctl.target.clone(), 320)
  }
  ouvir(window, 'keydown', e => {
    if (!ativo || e.target.closest?.('input,select,textarea')) return
    if (TECLA[e.code]) { teclas.add(TECLA[e.code]); e.preventDefault(); voo = null }
    else if (e.key === '+' || e.key === '=') zoom(0.75)
    else if (e.key === '-' || e.key === '_') zoom(1.33)
  })
  ouvir(window, 'keyup', e => { if (TECLA[e.code]) teclas.delete(TECLA[e.code]) })
  ouvir(window, 'blur', () => teclas.clear())
  function moverPonte(sim) { PONTE.mover = sim; PONTE.t0 = performance.now() - Math.acos(1 - 2 * (PONTE.g.position.z - PONTE.zMin) / (PONTE.zMax - PONTE.zMin)) / 0.18 * 1000 }
  let antes = performance.now()

  /* ---------- avatares: aparecem e somem pelo botão Avatares ----------
     PKS (pedido do Chai, 04/12/2026): só o senhor andando, em passo normal, com as duas mãos livres e sem voltar o percurso;
     sem os dois da escada (fumante e calculadora) e sem o da sala de reunião com as comidas da mesa. A equipe da fábrica continua. */
  const AV = { on: false, grupos: [] }
  const PARA_BAIXO = new THREE.Vector3(0, -1, 0)
  function pessoa(o) {
    const L = o.larg || 1, B = o.barriga || 0, Mu = o.musc || 1, rp = 1 + 0.28 * (L - 1)
    const M = (c, x) => mat(c, { roughness: 0.85, ...(x || {}) })
    const pele = M(o.pele, { roughness: 0.7 }), calca = M(o.calca, { roughness: 0.95 }), cam = M(o.camiseta), cab = M(o.cabelo, { roughness: 1 })
    const sap = o.neon ? new THREE.MeshStandardMaterial({ color: o.sapato, emissive: o.sapato, emissiveIntensity: 0.45, roughness: 0.5 }) : M(o.sapato, { roughness: 0.6 })
    const escuro = mat(0x1E1E1E)
    const g = new THREE.Group(); g.scale.setScalar(o.alt || 1); g.visible = false; cena.add(g); AV.grupos.push(g)
    const quadril = new THREE.Group(); quadril.position.y = 0.95; g.add(quadril)
    const parte = (geo, m, x, y, z, pai) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; pai.add(me); return me }
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14)
    const perna = (lado) => {
      const coxa = new THREE.Group(); coxa.position.set(lado * 0.095 * L, 0, 0); quadril.add(coxa)
      parte(cap(0.079 * rp, 0.3), calca, 0, -0.22, 0, coxa)
      const joelho = new THREE.Group(); joelho.position.y = -0.44; coxa.add(joelho)
      parte(cap(0.066 * rp, 0.31), calca, 0, -0.21, 0, joelho)
      parte(new THREE.CylinderGeometry(0.071 * rp, 0.075 * rp, 0.05, 14), calca, 0, -0.39, 0, joelho)
      const pe = new THREE.Group(); pe.position.y = -0.44; joelho.add(pe)
      parte(new RoundedBoxGeometry(0.115, 0.075, 0.28, 2, 0.035), sap, 0, -0.035, 0.05, pe)
      if (o.sola) parte(new THREE.BoxGeometry(0.122, 0.024, 0.286), mat(0xF4F4F2), 0, -0.064, 0.05, pe)
      return { coxa, joelho, pe }
    }
    const d = perna(-1), e = perna(1)
    parte(new THREE.SphereGeometry(0.165, 20, 14), calca, 0, -0.02, 0, quadril).scale.set(1.02 * L, 0.62, 0.74 + 0.15 * B)
    parte(new THREE.CylinderGeometry(0.168, 0.168, 0.045, 24), mat(0x4A3426, { roughness: 0.6 }), 0, 0.06, 0, quadril).scale.set(L, 1, 0.74 + 0.2 * B)
    const tronco = new THREE.Group(); tronco.position.y = 0.05; quadril.add(tronco)
    const perfil = [[0.158, 0], [0.172, 0.08], [0.184, 0.18], [0.18, 0.3], [0.183 * (0.92 + 0.08 * Mu), 0.42], [0.178 * (0.9 + 0.1 * Mu), 0.5], [0.15, 0.56], [0.09, 0.6], [0.045, 0.615]].map(([x, y]) => new THREE.Vector2(x, y))
    parte(new THREE.LatheGeometry(perfil, 28), cam, 0, 0, 0, tronco).scale.set(L, 1, 0.72 + 0.08 * Mu)
    parte(new THREE.SphereGeometry(0.13 + 0.05 * B, 18, 14), cam, 0, 0.17, 0.045 + 0.05 * B, tronco).scale.set(1.15 * L, 0.95, 0.75 + 0.25 * B)
    if (Mu > 1.2) for (const sx of [-1, 1]) parte(new THREE.SphereGeometry(0.085, 14, 10), cam, sx * 0.075 * L, 0.44, 0.06 + 0.03 * Mu, tronco).scale.set(1.1, 0.75, 0.6)
    if (o.mulher) for (const sx of [-1, 1]) parte(new THREE.SphereGeometry(0.062, 14, 10), cam, sx * 0.062 * L, 0.39, 0.1 + 0.02 * B, tronco).scale.set(1, 0.9, 0.8)
    if (o.colete) {   // colete refletivo
      const pc = [[0.17, 0.02], [0.185, 0.1], [0.197, 0.2], [0.193, 0.3], [0.2, 0.42], [0.19, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))
      parte(new THREE.LatheGeometry(pc, 28), M(o.colete, { roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0, tronco).scale.set(L * 1.02, 1, (0.72 + 0.08 * Mu) * 1.06)
      for (const y of [0.16, 0.3]) parte(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 28, 1, true), mat(0xE6E6E6, { metalness: 0.6, roughness: 0.3 }), 0, y, 0, tronco).scale.set(L * 1.03, 1, (0.72 + 0.08 * Mu) * 1.08)
    }
    if (o.jaleco) {   // jaleco branco até o meio da coxa
      parte(new THREE.CylinderGeometry(0.17, 0.2, 0.52, 28, 1, true), M(o.camiseta, { side: THREE.DoubleSide }), 0, -0.22, 0, tronco).scale.set(L * 1.05, 1, 0.85)
      for (let i = 0; i < 3; i++) parte(new THREE.SphereGeometry(0.009, 8, 6), mat(0xBBBBBB), 0, 0.28 - i * 0.14, 0.14, tronco)
    }
    parte(new THREE.TorusGeometry(0.052, 0.012, 6, 18), cam, 0, 0.6, 0, tronco).rotation.x = Math.PI / 2
    parte(new THREE.CylinderGeometry(0.047 * (0.9 + 0.1 * Mu), 0.052 * (0.9 + 0.15 * Mu), 0.11, 14), pele, 0, 0.64, 0, tronco)
    // cabeça com cabelo cheio
    const cabeca = new THREE.Group(); cabeca.position.set(0, 0.77, 0.015); tronco.add(cabeca)
    parte(new THREE.SphereGeometry(0.105, 24, 18), pele, 0, 0, 0, cabeca).scale.set(0.93, 1.08, 1)
    parte(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), cab, 0, 0.006, -0.006, cabeca).scale.set(0.98, 1.12, 1.05)
    parte(new THREE.SphereGeometry(0.11, 24, 12, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.25, Math.PI * 0.37), cab, 0, 0, -0.004, cabeca).scale.set(0.97, 1.09, 1.04)
    if (o.mulher) {   // cabelo preso em rabo de cavalo
      parte(new THREE.SphereGeometry(0.06, 14, 10), cab, 0, 0, -0.085, cabeca).scale.set(1.3, 1.1, 0.9)
      parte(new THREE.SphereGeometry(0.022, 10, 8), cab, 0, 0.03, -0.118, cabeca)
      parte(cap(0.032, 0.15), cab, 0, -0.07, -0.135, cabeca).rotation.x = 0.25
    }
    if (o.capacete) {
      const cm = mat(o.capacete, { roughness: 0.4 })
      parte(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), cm, 0, 0.04, -0.005, cabeca).scale.set(0.98, 1.05, 1.08)
      parte(new THREE.CylinderGeometry(0.135, 0.135, 0.012, 24), cm, 0, 0.04, 0.02, cabeca).scale.set(0.95, 1, 1.15)
    }
    if (o.barba) {
      const bb = M(o.barba, { roughness: 1 })
      parte(new THREE.SphereGeometry(0.104, 24, 14, -Math.PI * 0.15, Math.PI * 1.3, Math.PI * 0.5, Math.PI * 0.42), bb, 0, -0.004, 0.004, cabeca).scale.set(0.97, 1.18, 1.04)
      parte(new THREE.SphereGeometry(0.058, 14, 10), bb, 0, -0.098, 0.05, cabeca).scale.set(1.1, 0.9, 0.85)
      parte(cap(0.013, 0.06), bb, 0, -0.032, 0.098, cabeca).rotation.z = Math.PI / 2
    }
    parte(new THREE.SphereGeometry(0.02, 10, 8), pele, 0, 0, 0.104, cabeca).scale.set(0.9, 1.1, 1.1)
    const sobr = M(o.sobrancelha || o.cabelo, { roughness: 1 })
    for (const lado of [-1, 1]) {
      parte(new THREE.SphereGeometry(0.01, 8, 6), escuro, lado * 0.034, 0.018, 0.092, cabeca)
      parte(cap(0.006, 0.028), sobr, lado * 0.035, 0.05, 0.096, cabeca).rotation.z = Math.PI / 2 + lado * 0.15
      parte(new THREE.SphereGeometry(0.022, 10, 8), pele, lado * 0.097, 0.005, 0, cabeca).scale.set(0.45, 1.1, 0.75)
    }
    if (o.oculos) {   // óculos transparentes: lente clara e armação fina prateada
      const lente = new THREE.MeshStandardMaterial({ color: 0xE8F4F8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })
      const arm = mat(0xCDD2D6, { metalness: 0.8, roughness: 0.3 })
      for (const lado of [-1, 1]) {
        parte(new THREE.CircleGeometry(0.023, 20), lente, lado * 0.035, 0.018, 0.101, cabeca)
        parte(new THREE.TorusGeometry(0.024, 0.0028, 6, 20), arm, lado * 0.035, 0.018, 0.1, cabeca)
        const haste = parte(new THREE.BoxGeometry(0.003, 0.003, 0.09), arm, lado * 0.06, 0.02, 0.055, cabeca); haste.rotation.y = lado * 0.12
      }
      parte(new THREE.BoxGeometry(0.022, 0.003, 0.003), arm, 0, 0.022, 0.102, cabeca)
    }
    // braços com manga curta e mão
    const braco = (lado) => {
      const ombro = new THREE.Group(); ombro.position.set(lado * 0.2 * L, 0.51, 0); tronco.add(ombro)
      parte(new THREE.SphereGeometry(0.068 * Mu, 14, 10), cam, 0, -0.01, 0, ombro)
      parte(cap(0.062 * Mu, 0.1), cam, 0, -0.08, 0, ombro)
      const pb = o.jaleco ? cam : pele
      parte(cap(0.047 * Mu, 0.2), pb, 0, -0.16, 0, ombro)
      const cot = new THREE.Group(); cot.position.y = -0.29; ombro.add(cot)
      parte(cap(0.041 * (0.85 + 0.15 * Mu), 0.19), pb, 0, -0.12, 0, cot)
      const mao = new THREE.Group(); mao.position.y = -0.28; cot.add(mao)
      parte(new RoundedBoxGeometry(0.07, 0.095, 0.034, 2, 0.015), pele, 0, 0.005, 0, mao)
      parte(cap(0.013, 0.03), pele, -lado * 0.036, 0.02, 0.016, mao).rotation.z = -0.6 * lado
      return { ombro, cot, mao }
    }
    return { g, quadril, tronco, cabeca, d, e, bd: braco(-1), be: braco(1), parte, L, B }
  }
  // braço por alvo (dois ossos): a mão vai até o ponto pedido, no espaço do tronco; "dica" diz para onde aponta o cotovelo
  const _u = new THREE.Vector3(), _pp = new THREE.Vector3(), _el = new THREE.Vector3(), _h = new THREE.Vector3(), _q = new THREE.Quaternion()
  function alcancar(b, alvo, dica) {
    const a = 0.29, c = 0.28, S = b.ombro.position
    _u.copy(alvo).sub(S); const d = Math.min(_u.length(), a + c - 0.002); _u.normalize()
    const x = (a * a - c * c + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x))
    _pp.copy(dica).addScaledVector(_u, -dica.dot(_u)).normalize()
    _el.copy(S).addScaledVector(_u, x).addScaledVector(_pp, h)
    b.ombro.quaternion.setFromUnitVectors(PARA_BAIXO, _h.copy(_el).sub(S).normalize())
    _h.copy(S).addScaledVector(_u, d).sub(_el).normalize().applyQuaternion(_q.copy(b.ombro.quaternion).invert())
    b.cot.quaternion.setFromUnitVectors(PARA_BAIXO, _h)
  }
  // passada; com "manca" a perna esquerda dói: pouco apoio nela, joelho duro, jogada para fora, corpo afunda e pende
  function passo(p, f, amp, manca) {
    const apoioE = manca ? Math.max(0, Math.cos(f)) : 0, balE = Math.max(0, -Math.cos(f))
    const hd = 0.42 * Math.sin(f) * amp, he = -(manca ? 0.22 : 0.42) * Math.sin(f) * amp
    const jd = (0.95 * Math.pow(Math.max(0, Math.cos(f)), 1.3) + 0.06) * amp
    const je = (manca ? 0.22 * balE + 0.03 : 0.95 * Math.pow(balE, 1.3) + 0.06) * amp
    p.d.coxa.rotation.x = -hd; p.d.joelho.rotation.x = jd; p.d.pe.rotation.x = hd - jd
    p.e.coxa.rotation.x = -he; p.e.joelho.rotation.x = je; p.e.pe.rotation.x = he - je
    p.e.coxa.rotation.z = manca ? 0.17 * balE * amp : 0
    p.quadril.position.y = 0.95 + (0.018 * Math.cos(2 * f) - 0.075 * apoioE) * amp
    p.quadril.rotation.z = 0.07 * apoioE * amp
    p.tronco.rotation.z = -0.2 * apoioE * amp
    p.tronco.rotation.y = 0.07 * Math.sin(f) * amp
  }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z)
  const lerp = (a, b, k) => a + (b - a) * k, suave = k => k * k * (3 - 2 * k)

  /* 1. senhor de barba e cabelo brancos, óculos, jeans e camiseta: anda em passo normal pela fábrica, com os braços soltos */
  const SR = { fase: 0, i: 1, amp: 0 }
  {
    const p = SR.p = pessoa({ alt: 1, larg: 1.05, barriga: 0.5, pele: 0xE0B193, cabelo: 0xEDEBE6, barba: 0xF2F0EB, oculos: true, camiseta: 0x2F3D52, calca: 0x3E5F8A, sapato: 0x3A2A20 })
    p.tronco.rotation.x = 0.03
    const P = (x, z) => V3(x, 0, z)
    SR.rota = [P(6.4, 45.6), P(3.4, 42), P(3.4, 24.8), P(15.4, 24.8), P(3.4, 24.8), P(3.4, 16.75), P(17.6, 16.75), P(3.4, 16.75), P(3.4, 8.82), P(17.8, 8.82), P(3.4, 8.82), P(3.4, 42)]
  }
  // braço solto balançando ao contrário da perna do mesmo lado
  function bracoSolto(p, b, lado, f, amp) {
    const S = b.ombro.position, bal = 0.16 * Math.sin(f) * amp * lado
    alcancar(b, V3(S.x * 1.08, S.y - 0.53, S.z + 0.03 + bal), V3(0, 0, -1))
  }
  function senhor(dt) {
    const S = SR, p = S.p, g = p.g, alvo = S.rota[S.i]
    S.amp += (1 - S.amp) * Math.min(1, dt * 5)
    const dd = alvo.clone().sub(g.position); dd.y = 0; const dist = dd.length()
    if (dist < 0.06) S.i = (S.i + 1) % S.rota.length
    else {
      S.fase += dt * 5.2
      g.position.addScaledVector(dd.normalize(), Math.min(dist, 0.85 * dt))
      const ang = Math.atan2(dd.x, dd.z); let dif = ang - g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif)); g.rotation.y += dif * Math.min(1, dt * 4)
    }
    p.cabeca.rotation.x = 0.05; p.cabeca.rotation.y = 0
    passo(p, S.fase, S.amp, false)
    bracoSolto(p, p.bd, 1, S.fase, S.amp)
    bracoSolto(p, p.be, -1, S.fase, S.amp)
  }

  function avatares(dt, t) {
    senhor(dt)
    TRAB.forEach(f => f(dt, t))
  }
  /* ---------- equipe da fábrica: operadoras, qualidade, líder, trocador de molde, ferramenteiro e jacaré (também no botão Avatares) ---------- */
  const TRAB = []
  const _w = new THREE.Vector3(), _w2 = new THREE.Vector3()
  function maoEm(p, b, mundo, dica) { _w2.copy(mundo); p.tronco.worldToLocal(_w2); alcancar(b, _w2, dica) }
  const DD = V3(-0.7, -0.5, -0.4), DE = V3(0.7, -0.5, -0.4)
  const PELES = [0xE8BC9A, 0xC68E6A, 0x8D5A3B, 0xF0CDB0, 0x6B4330, 0xD9A57F, 0xB57B55]
  const CABELOS = [0x2A1A12, 0x111111, 0x6B4226, 0xC9A060, 0x8A3B1C, 0x3B2A20, 0x1A1512]
  let nOp = 0
  function operadora(o) {
    const k = nOp++
    return pessoa({ alt: 0.91 + (k * 37 % 9) / 100, larg: 0.9 + (k % 3) * 0.06, barriga: (k % 4) * 0.13, musc: 0.8, mulher: true, pele: PELES[k % PELES.length], cabelo: CABELOS[(k * 5) % CABELOS.length], camiseta: 0x375249, calca: 0x2B2F36, sapato: 0x1E1E1E, ...(o || {}) })
  }
  function naMaquina(p, q, x, z, rotY) { q.g.add(p.g); p.g.position.set(x, 0, z); p.g.rotation.y = rotY }
  const frenteBanc = q => q.s * (q.Wm / 2 + 1.5)
  const viradaMaq = q => q.s > 0 ? Math.PI : 0
  const naBancada = (q, x, y, z) => q.g.localToWorld(_w.set(x, y, q.bz + q.s * z))
  const barra = (a, b, r, cor, pai) => {
    const d = b.clone().sub(a), me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), typeof cor === 'number' ? mat(cor) : cor)
    me.position.copy(a).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); me.castShadow = true; pai.add(me); return me
  }
  // operadora em pé na bancada: pega o pote, confere e guarda na caixa
  function emPe(id, dx, o) {
    const q = maquinas.get(id), p = operadora(o), ph = Math.random() * 6, ld = q.s > 0 ? 1 : -1
    naMaquina(p, q, q.xm + dx, frenteBanc(q), viradaMaq(q))
    p.tronco.rotation.x = 0.2
    TRAB.push((dt, t) => {
      const u = t * 0.9 + ph, a = 0.5 + 0.5 * Math.sin(u), b = 0.5 + 0.5 * Math.sin(u * 1.3 + 1)
      p.quadril.rotation.z = 0.03 * Math.sin(u * 0.3); p.cabeca.rotation.x = 0.38 + 0.08 * Math.sin(u * 0.7); p.cabeca.rotation.y = 0.25 * Math.sin(u * 0.4)
      p.g.updateMatrixWorld(true)
      maoEm(p, p.bd, naBancada(q, q.xm + dx + ld * (0.1 + 0.25 * a), 0.97 + 0.06 * Math.max(0, Math.sin(u * 2)), 0.22), DD)
      maoEm(p, p.be, naBancada(q, q.xm + dx - ld * (0.12 + 0.12 * b), 0.96, 0.25), DE)
    })
    return p
  }
  ;['19', '15', '20', '18', 'ROMI'].forEach(id => emPe(id, -0.3))
  ;['22', '23', '24'].forEach(id => { emPe(id, -0.65); emPe(id, 0.65) })
  emPe('21', -0.55); emPe('17', -0.85)
  // 90T: duas operadoras sentadas, uma de frente para a outra, nas pontas da bancada
  {
    const q = maquinas.get('1')
    for (const lado of [-1, 1]) {
      const p = operadora(), ph = lado * 1.7, x = q.xm + lado * 1.55
      const bq = new THREE.Group(); bq.position.set(x, 0, q.bz); q.g.add(bq)
      cil(0.19, 0.19, 0.05, 0x2b2b2b, 0, 0.47, 0, bq, 20); cil(0.025, 0.025, 0.45, 0x8a8f94, 0, 0.23, 0, bq, 8); cil(0.2, 0.22, 0.03, 0x555555, 0, 0.015, 0, bq, 20)
      naMaquina(p, q, x, q.bz, lado < 0 ? Math.PI / 2 : -Math.PI / 2)
      p.quadril.position.y = 0.53 / p.g.scale.y
      for (const pr of [p.d, p.e]) { pr.coxa.rotation.x = -1.5; pr.joelho.rotation.x = 1.5; pr.pe.rotation.x = 0 }
      p.d.coxa.rotation.y = 0.08; p.e.coxa.rotation.y = -0.08
      p.tronco.rotation.x = 0.3; p.quadril.position.y = 0.53 / p.g.scale.y
      const passoSentada = p.quadril.position.y
      TRAB.push((dt, t) => {
        const u = t * 1.1 + ph
        p.quadril.position.y = passoSentada
        p.cabeca.rotation.x = 0.35 + 0.1 * Math.sin(u * 0.5); p.cabeca.rotation.y = 0.2 * Math.sin(u * 0.33)
        p.g.updateMatrixWorld(true)
        const xb = q.xm + lado * 0.88, zd = -lado * 0.13 * q.s
        maoEm(p, p.bd, q.g.localToWorld(_w.set(xb + lado * 0.05 * Math.sin(u * 3), 0.97, q.bz + zd + 0.03 * Math.sin(u * 2))), DD)
        maoEm(p, p.be, q.g.localToWorld(_w.set(xb - lado * 0.04, 0.97 + 0.02 * Math.sin(u * 1.5), q.bz - zd)), DE)
      })
    }
  }
  // qualidade na 200T: jaleco branco, óculos, analisando a peça com o paquímetro
  {
    const q = maquinas.get('21'), p = operadora({ jaleco: true, camiseta: 0xF8F8F6, calca: 0x3B4250, cabelo: 0x3B2A20, pele: 0xE0B193, oculos: true, alt: 0.97 })
    naMaquina(p, q, q.xm + 0.9, frenteBanc(q) + q.s * 0.15, viradaMaq(q))
    pote(0.2, 0.1, 0.15, 0xA8D8D0, 0, -0.13, 0.03, p.be.mao)
    caixa(0.012, 0.17, 0.025, 0xC8CCD0, 0, -0.11, 0.03, p.bd.mao); caixa(0.035, 0.012, 0.025, 0xC8CCD0, 0.012, -0.03, 0.03, p.bd.mao)
    TRAB.push((dt, t) => {
      p.tronco.rotation.x = 0.06; p.cabeca.rotation.x = 0.5 + 0.05 * Math.sin(t * 0.8); p.cabeca.rotation.y = 0.12 * Math.sin(t * 0.5)
      alcancar(p.be, V3(0.06, 0.43 + 0.02 * Math.sin(t * 0.6), 0.32), V3(1, -0.6, -0.3))
      alcancar(p.bd, V3(-0.05 + 0.03 * Math.sin(t * 1.1), 0.44, 0.31), V3(-1, -0.6, -0.3))
    })
  }
  // líder na 550, ao lado da operadora, mexendo no painel da injetora
  {
    const q = maquinas.get('17'), p = pessoa({ alt: 1.03, larg: 1.1, barriga: 0.35, pele: 0xD9A57F, cabelo: 0x2A2A2A, camiseta: 0x3D4650, calca: 0x2B2F36, sapato: 0x222222 })
    naMaquina(p, q, q.xc + 0.15, q.s * (q.Wm / 2 + 0.62), viradaMaq(q))
    TRAB.push((dt, t) => {
      p.cabeca.rotation.x = -0.12; p.cabeca.rotation.y = 0.05 * Math.sin(t * 0.7)
      p.g.updateMatrixWorld(true)
      const toque = Math.max(0, Math.sin(t * 2.3))
      maoEm(p, p.bd, q.g.localToWorld(_w.set(q.xc + 0.15 + 0.12 * Math.sin(t * 0.8), q.yP + 0.78 + 0.07 * Math.sin(t * 1.7), q.s * (q.Wm / 2 + 0.26 + 0.05 * toque))), DD)
      alcancar(p.be, V3(0.21 * p.L, 0.07, 0.05), V3(1, 0, -0.7))       // mão na cintura
    })
  }
  // trocador de molde: capacete, colete, controle da ponte rolante na mão ligado por um cabo fino
  const TM = { p: pessoa({ alt: 1.0, larg: 1.12, barriga: 0, musc: 1.2, pele: 0xC68E6A, cabelo: 0x1A1512, camiseta: 0x2F3A45, calca: 0x2E3B4E, sapato: 0x2A2A2A, colete: 0xFF6A13, capacete: 0xF2C200 }), fase: 0, amp: 0 }
  {
    const p = TM.p; p.g.position.set(3.95, 0, PONTE.z + 1.5); p.g.rotation.y = Math.PI / 2
    TM.ctrl = caixa(0.085, 0.22, 0.07, 0xF2C200, 0, -0.12, 0.04, p.bd.mao)
    ;[[0x2fbf4a, 0.05], [0x2fbf4a, 0.0], [0xc62828, -0.05]].forEach(([c, y]) => cil(0.012, 0.012, 0.012, c, 0, y, 0.036, TM.ctrl, 10).rotation.x = Math.PI / 2)
    const xt = W * 0.62, festao = barra(V3(3.95, 7.42, 0.6), V3(xt, 7.42, 0.6), 0.012, 0x1a1a1a, PONTE.g); festao.visible = false; AV.grupos.push(festao)
    TM.cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), mat(0x1a1a1a)); TM.cabo.visible = false; cena.add(TM.cabo); AV.grupos.push(TM.cabo)
    TRAB.push((dt, t) => {
      const g = p.g, dz = PONTE.g.position.z + 1.5 - g.position.z
      const v = Math.abs(dz) > 0.08 ? Math.sign(dz) * Math.min(Math.abs(dz), 1.6 * dt) : 0, anda = v !== 0
      g.position.z += v
      TM.amp += ((anda ? 1 : 0) - TM.amp) * Math.min(1, dt * 5); TM.fase += dt * 6.5 * (0.4 + 0.6 * TM.amp)
      const alvo = anda ? (v < 0 ? Math.PI : 0) : Math.PI / 2; let dif = alvo - g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif)); g.rotation.y += dif * Math.min(1, dt * 4)
      passo(p, TM.fase, TM.amp, false)
      p.cabeca.rotation.x = lerp(-0.35, 0.15, TM.amp)
      alcancar(p.bd, V3(-0.07, 0.3, 0.3), DD)
      alcancar(p.be, V3(-0.01, 0.34 + 0.012 * Math.sin(t * 5), 0.33), DE)
      p.g.updateMatrixWorld(true)
      const A = V3(3.95, 7.42, PONTE.g.position.z + 0.6), B = TM.ctrl.localToWorld(_w.set(0, 0.11, 0)), d = B.clone().sub(A)
      TM.cabo.position.copy(A).addScaledVector(d, 0.5); TM.cabo.scale.set(1, d.length(), 1); TM.cabo.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize())
    })
  }
  // ferramenteiro na bancada da ferramentaria, limando uma peça na morsa
  {
    const bd = noChao(AREAS.bancadaDir), xb = bd.x - bd.w / 2 + 0.45, zm = bd.z - bd.d / 2 + 1.2 + 1.4
    const p = pessoa({ alt: 1.0, larg: 1.06, barriga: 0.45, pele: 0xE0B193, cabelo: 0x5E5E5E, barba: 0x5E5E5E, oculos: true, camiseta: 0x2F4E7A, calca: 0x2F4E7A, sapato: 0x222222 })
    p.g.position.set(xb + 0.62, 0, zm); p.g.rotation.y = -Math.PI / 2
    caixa(0.022, 0.3, 0.012, 0x7a7f85, 0, -0.2, 0.02, p.bd.mao)
    TRAB.push((dt, t) => {
      const u = Math.sin(t * 3.2)
      p.tronco.rotation.x = 0.32 + 0.05 * u; p.cabeca.rotation.x = 0.4; p.quadril.rotation.z = 0.02 * u
      p.g.updateMatrixWorld(true)
      maoEm(p, p.bd, _w.set(xb + 0.2 + 0.12 * u, 1.17, zm - 0.03), DD)
      maoEm(p, p.be, _w.set(xb - 0.05 + 0.12 * u, 1.14, zm + 0.02), DE)
    })
  }
  // operador levando um palete de matéria-prima com o jacaré pelo corredor da esquerda
  const JC = { g: new THREE.Group(), ang: Math.PI, dir: -1, modo: 'anda', k: 0, fase: 0 }
  {
    const g = JC.g; g.visible = false; g.position.set(3.5, 0, 40.5); g.rotation.y = Math.PI; cena.add(g); AV.grupos.push(g)
    const p = JC.p = pessoa({ alt: 0.98, larg: 1.08, barriga: 0.2, musc: 1.15, pele: 0x8D5A3B, cabelo: 0x111111, camiseta: 0x6B7480, calca: 0x34495E, sapato: 0x2A2A2A })
    g.add(p.g); p.g.position.set(0, 0, 0)
    const verm = 0xC62828
    caixa(0.52, 0.3, 0.28, verm, 0, 0.27, -0.82, g)                                    // corpo hidráulico
    const rd = cil(0.085, 0.085, 0.34, 0x2b2b2b, 0, 0.085, -0.82, g, 16); rd.rotation.z = Math.PI / 2
    for (const x of [-0.27, 0.27]) {
      caixa(0.17, 0.07, 1.2, verm, x, 0.085, -1.55, g)                                  // garfos
      const r2 = cil(0.04, 0.04, 0.12, 0x2b2b2b, x, 0.04, -2.05, g, 12); r2.rotation.z = Math.PI / 2
    }
    JC.pega = V3(-0.24, 0.84, -0.42)
    barra(V3(0, 0.38, -0.8), JC.pega, 0.022, verm, g)                                  // timão
    barra(V3(-0.34, 0.86, -0.42), V3(-0.14, 0.86, -0.42), 0.02, 0x1a1a1a, g)            // pegador
    caixa(1.0, 0.13, 1.2, 0x9c7a4c, 0, 0.19, -1.55, g)                                  // palete
    const saco = new RoundedBoxGeometry(0.46, 0.15, 0.56, 2, 0.06)
    for (let c = 0; c < 3; c++) for (const x of [-0.24, 0.24]) for (const z of [-1.84, -1.26]) {
      const s = new THREE.Mesh(saco, mat(c % 2 ? 0xEDEAE2 : 0xF3F1EC, { roughness: 0.9 })); s.position.set(x, 0.33 + c * 0.15, z); s.castShadow = true; g.add(s)
    }
    placa(texto(['PP'], { larg: 256, alt: 128, fundo: '#F3F1EC', borda: null, cor: '#375249', tam: 80 }), 0.3, 0.15, 0, 0.63, -0.97, 0, g)
    TRAB.push((dt, t) => {
      if (JC.modo === 'anda') {
        g.position.z += JC.dir * 0.85 * dt; JC.fase += dt * 5.4
        if (JC.dir < 0 && g.position.z < 9.4) { JC.modo = 'vira'; JC.k = 0; JC.de = Math.PI; JC.para = 2 * Math.PI }
        if (JC.dir > 0 && g.position.z > 41) { JC.modo = 'vira'; JC.k = 0; JC.de = 2 * Math.PI; JC.para = Math.PI }
      } else {
        JC.k += dt / 2.8; JC.fase += dt * 4
        JC.ang = lerp(JC.de, JC.para, suave(Math.min(1, JC.k)))
        if (JC.k >= 1) { JC.modo = 'anda'; JC.dir = -JC.dir }
      }
      g.rotation.y = JC.ang
      passo(p, JC.fase, JC.modo === 'anda' ? 1 : 0.5, false)
      p.tronco.rotation.x = 0.1
      p.g.updateMatrixWorld(true)
      maoEm(p, p.bd, g.localToWorld(_w.set(JC.pega.x + 0.02, JC.pega.y + 0.02, JC.pega.z)), V3(-0.8, -0.2, 0.4))
      alcancar(p.be, V3(0.22 * p.L, -0.05, 0.03 - 0.09 * Math.sin(JC.fase)), DE)
    })
  }

  function verAvatares(sim) {
    AV.on = sim; AV.grupos.forEach(g => { g.visible = AV.on })
    if (AV.on) {
      const S = SR; S.p.g.position.copy(S.rota[0]); S.i = 1; S.fase = 0; S.amp = 0; S.p.g.rotation.y = -2.3
      TM.p.g.position.z = PONTE.g.position.z + 1.5
      voar(V(1.0, 8.5, 47.0), V(9.5, 0.6, 22.0))
    }
  }

  /* laço */
  let ativo = true
  function tamanho() { const w = palco.clientWidth, h = palco.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
  const obs = new ResizeObserver(tamanho); obs.observe(palco)
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches
  renderer.setAnimationLoop(() => {
    const agora = performance.now(), dt = Math.min(0.05, (agora - antes) / 1000); antes = agora
    if (!ativo) return
    if (AV.on) avatares(dt, agora / 1000)
    if (!reduzir) for (const h of VENT) h.rotation.z += dt * 13
    // ciclo de injeção: fecha e injeta, abre, o robô desce e tira o pote, fecha de novo
    if (!reduzir) for (const q of maquinas.values()) {
      const u = ((agora / 1000 + q.off) % q.T) / q.T
      let a = u < 0.55 ? 0 : u < 0.65 ? (u - 0.55) / 0.1 : u < 0.85 ? 1 : u < 0.95 ? 1 - (u - 0.85) / 0.1 : 0
      a = a * a * (3 - 2 * a); q.mov.position.x = a * q.abre
      q.peca.visible = u > 0.63 && u < 0.76
      if (q.braco) q.braco.position.y = q.braco.userData.y0 - 0.55 * (u > 0.66 && u < 0.84 ? Math.sin((u - 0.66) / 0.18 * Math.PI) : 0)
    }
    if (PONTE.mover && !reduzir) PONTE.g.position.z = PONTE.zMin + (PONTE.zMax - PONTE.zMin) * (0.5 - 0.5 * Math.cos((agora - PONTE.t0) / 1000 * 0.18))
    if (teclas.size) {
      const fr = new THREE.Vector3(); camera.getWorldDirection(fr); fr.y = 0
      if (fr.lengthSq() < 1e-6) fr.set(0, 0, -1)
      fr.normalize()
      const lado = new THREE.Vector3(-fr.z, 0, fr.x)
      const v = dt * Math.max(4, camera.position.distanceTo(ctl.target) * 0.6)
      const passo = fr.multiplyScalar(((teclas.has('f') ? 1 : 0) - (teclas.has('t') ? 1 : 0)) * v).add(lado.multiplyScalar(((teclas.has('d') ? 1 : 0) - (teclas.has('e') ? 1 : 0)) * v))
      const alvo = ctl.target.clone().add(passo)
      alvo.x = Math.max(XS - 4, Math.min(W + 4, alvo.x)); alvo.z = Math.max(-4, Math.min(L + 4, alvo.z))
      camera.position.add(alvo.clone().sub(ctl.target)); ctl.target.copy(alvo)
    }
    if (voo) {
      const k = Math.min(1, (performance.now() - voo.t0) / (reduzir ? 1 : voo.ms)), s = 1 - Math.pow(1 - k, 3)
      camera.position.lerpVectors(voo.de, voo.para, s); ctl.target.lerpVectors(voo.ade, voo.apara, s)
      if (k >= 1) voo = null
    }
    ctl.update()
    // nome menor quando a câmera chega perto (não tapa a máquina)
    for (const q of maquinas.values()) { const w = Math.min(2.9, Math.max(0.9, camera.position.distanceTo(q.sp.position) * 0.1)); q.sp.scale.set(w, w * (q.asp || 160 / 512), 1) }
    for (const r of rotulos) { const w = Math.min(r.userData.larg, Math.max(0.9, camera.position.distanceTo(r.position) * 0.1)); r.scale.set(w, w * 160 / 512, 1) }
    renderer.render(cena, camera)
  })
  tamanho(); pintar()

  // galpões (pedido do Chai, 04/12/2026): inteiro, só a fábrica ou só o estoque
  let FAB = null
  {
    const fab = new THREE.Group(); fab.name = 'fabrica'
    for (const o of [...cena.children]) if (o !== EST && !o.isLight && o !== sol.target && o !== foco.target) fab.add(o)
    cena.add(fab); FAB = fab
  }
  let modo = 'inteiro'
  function galpao(nome, ir = true) {
    modo = nome === 'fabrica' || nome === 'estoque' ? nome : 'inteiro'
    FAB.visible = modo !== 'estoque'; EST.visible = modo !== 'fabrica'
    if (modo === 'estoque' && escolhida) escolher(null)
    if (ir) { const [p, a] = VISTAS[modo === 'fabrica' ? 'geral' : modo](); voar(p, a) }
  }
  function escolher(id) { if (id && modo === 'estoque') galpao('fabrica'); escolhida = id || null; pintar(); destacar() }
  return {
    galpao,
    modo: () => modo,
    pintar(c) { carga = c || {}; pintar() },
    escolher,
    vista(nome) {
      if (nome === 'geral') nome = modo === 'fabrica' ? 'geral' : modo
      else if (modo === 'estoque') galpao('fabrica', false)
      const [p, a] = VISTAS[nome](); voar(p, a)
    },
    zoom,
    carga(sim) { mostrarCarga = sim; pintar() },
    nomes(sim) { mostrarNomes = sim; pintar() },
    ponte(sim) { if (sim && modo === 'estoque') galpao('fabrica', false); moverPonte(sim) },
    avatares(sim) { if (sim && modo === 'estoque') galpao('fabrica', false); verAvatares(sim) },
    fundo: destacar,
    destruir() {
      renderer.setAnimationLoop(null); obs.disconnect(); for (const [a, ev, f] of ouvintes) a.removeEventListener(ev, f)
      ctl.dispose()
      cena.traverse(o => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { m.map?.dispose?.(); m.dispose?.() } })
      renderer.dispose(); renderer.domElement.remove()
    },
  }
}
