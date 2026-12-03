/*
  Primeira tela: globo de espelhos, cubos de gelo, lasers e névoa de luz (three.js).
  A cena vive só dentro da abertura e para de desenhar quando ela sai da tela.
*/
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const canvas = document.getElementById("cena");
const abre = document.getElementById("inicio");
const raiz = document.documentElement;
const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
} catch (erro) {
  raiz.classList.add("sem-3d");
  throw erro;
}

// mesmas cores do site: noite, verde-limão e azul cobalto
const COR = { fundo: 0x07080f, lima: 0xc8ff2e, cobalto: 0x3550ff, anil: 0x6a3dff };
const BPM = 126;

// sorteio com semente: a cena nasce igual a cada visita
let semente = 23;
const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;

// celular: começa direto na qualidade leve (sem esperar quadros lentos para descobrir)
const celular = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 600;
renderer.setPixelRatio(Math.min(devicePixelRatio, celular ? 1 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.transmissionResolutionScale = 0.6;

const cena = new THREE.Scene();
cena.background = new THREE.Color(COR.fundo);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 160);

/* ---- ambiente refletido no globo e no gelo: painéis de luz colorida ---- */
{
  const amb = new THREE.Scene();
  amb.background = new THREE.Color(0x0a0b14);
  const caixa = new THREE.BoxGeometry(1, 1, 1);
  const paleta = [
    [COR.cobalto, 2.8],
    [COR.lima, 2.2],
    [0xffffff, 3.2],
    [COR.anil, 2.6],
  ];
  for (let i = 0; i < 22; i++) {
    const [c, forca] = paleta[i % paleta.length];
    const m = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(forca) }));
    m.position.setFromSphericalCoords(9, Math.acos(2 * sorte() - 1), sorte() * Math.PI * 2);
    m.scale.set(0.6 + sorte() * 2.4, 0.3 + sorte() * 1.2, 1);
    m.lookAt(0, 0, 0);
    amb.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(amb, 0.02).texture;
  pmrem.dispose();
}

/* ---- névoa de luz ao fundo (opaca, para refratar dentro do gelo) ---- */
const nevoa = new THREE.Mesh(
  new THREE.PlaneGeometry(130, 76),
  new THREE.ShaderMaterial({
    uniforms: {
      uTempo: { value: 0 },
      uPulso: { value: 0 },
      uFundo: { value: new THREE.Color(COR.fundo) },
      uA: { value: new THREE.Color(COR.cobalto) },
      uB: { value: new THREE.Color(COR.anil) },
      uC: { value: new THREE.Color(COR.lima) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTempo; uniform float uPulso;
      uniform vec3 uFundo, uA, uB, uC;
      varying vec2 vUv;
      float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ruido(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), f.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + 1.0), f.x), f.y);
      }
      float fumaca(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * ruido(p); p = p * 2.03 + 7.1; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 p = vUv * vec2(1.7, 1.0);
        float t = uTempo * 0.045;
        float a = fumaca(p * 3.0 + vec2(t, -t * 0.6));
        float b = fumaca(p * 2.2 + vec2(-t * 0.8, t) + 4.0);
        float g1 = exp(-distance(vUv, vec2(0.68 + 0.04 * sin(t * 3.0), 0.56)) * 5.5);
        float g2 = exp(-distance(vUv, vec2(0.3, 0.36 + 0.04 * cos(t * 2.3))) * 6.0);
        float g3 = exp(-distance(vUv, vec2(0.55, 0.82)) * 5.0);
        vec3 luz = uA * g1 * (0.12 + 0.55 * a);
        luz += uB * g2 * (0.08 + 0.42 * b);
        luz += uC * g3 * (0.04 + 0.3 * a * b * 1.6);
        vec3 cor = uFundo + luz * (0.3 + 0.05 * uPulso);
        gl_FragColor = vec4(cor, 1.0);
      }`,
  })
);
nevoa.position.set(0, 3, -24);
cena.add(nevoa);

/* ---- lasers: feixes finos e opacos, então também aparecem refratados no gelo ---- */
const leques = [];
{
  const geo = new THREE.PlaneGeometry(0.034, 70);
  geo.translate(0, -35, 0); // uma ponta do feixe na origem
  const fazer = (cor, x, y, z, base, n) => {
    const mat = new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide });
    const grupo = new THREE.Group();
    grupo.position.set(x, y, z);
    const feixes = [];
    for (let i = 0; i < n; i++) {
      const f = new THREE.Mesh(geo, mat);
      grupo.add(f);
      feixes.push(f);
    }
    cena.add(grupo);
    leques.push({ mat, feixes, base, cor: new THREE.Color(cor), fase: leques.length * 1.9 });
  };
  // os dois leques nascem fora da tela e varrem a metade direita, longe do texto
  fazer(COR.lima, -1, 14, -12, 0.62, 4);
  fazer(COR.cobalto, 15, 12, -13, -0.5, 4);
}

/* ---- cubos de gelo ---- */
const gelo = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  roughness: 0.14,
  metalness: 0,
  transmission: 1,
  thickness: 1.2,
  ior: 1.31,
  attenuationColor: new THREE.Color(0xd6e4ff),
  attenuationDistance: 9,
  clearcoat: 1,
  clearcoatRoughness: 0.1,
  envMapIntensity: 1.6,
});
const cubos = [];
{
  const geo = new RoundedBoxGeometry(1, 1, 1, 5, 0.13);
  //            x     y     z    tamanho
  const mapa = [
    [7.2, 5.9, -2.5, 0.95],
    [2.0, 5.9, -3.5, 0.7],
    [7.1, 1.1, -1.5, 1.1],
    [1.9, 0.7, 1.5, 0.55],
    [-6.8, 5.6, -4.0, 1.0],
    [8.9, 3.5, -5.5, 1.3],
    [-1.6, 6.6, -5.0, 0.8],
    [-7.9, 1.2, -3.0, 0.7],
    [0.4, -0.2, -6.0, 1.2],
    [5.4, 6.7, 1.5, 0.4],
    [-3.6, -0.3, 2.5, 0.45],
  ];
  mapa.forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(geo, gelo);
    m.rotation.set(sorte() * 6.28, sorte() * 6.28, sorte() * 6.28);
    cena.add(m);
    cubos.push({
      m, x, y, z, s,
      indice: i,
      giro: new THREE.Vector3(sorte() - 0.5, sorte() - 0.5, sorte() - 0.5).multiplyScalar(0.5),
      fase: sorte() * 6.28,
    });
  });
}

/* ---- globo de espelhos: a peça central ---- */
const globo = new THREE.Group();
const GLOBO = { x: 4.3, y: 3.35, raio: 1.6 };
{
  const R = GLOBO.raio;
  const aneis = 30;
  const lado = (Math.PI * R) / aneis;
  const pontos = [];
  for (let i = 0; i < aneis; i++) {
    const phi = ((i + 0.5) / aneis) * Math.PI;
    const n = Math.max(3, Math.round((2 * Math.PI * R * Math.sin(phi)) / lado));
    for (let j = 0; j < n; j++) pontos.push([phi, (j / n) * Math.PI * 2]);
  }
  const espelhos = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(lado * 0.9, lado * 0.9),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.07, envMapIntensity: 1.7 }),
    pontos.length
  );
  const o = new THREE.Object3D();
  const cor = new THREE.Color();
  const fora = new THREE.Vector3();
  pontos.forEach(([phi, theta], k) => {
    o.position.setFromSphericalCoords(R, phi, theta);
    o.lookAt(fora.copy(o.position).multiplyScalar(2));
    o.rotateX((sorte() - 0.5) * 0.09);
    o.rotateY((sorte() - 0.5) * 0.09);
    o.updateMatrix();
    espelhos.setMatrixAt(k, o.matrix);
    espelhos.setColorAt(k, cor.setScalar(0.72 + sorte() * 0.28));
  });
  globo.add(espelhos);
  globo.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0x07070b, metalness: 1, roughness: 0.5 })
    )
  );
  const cabo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 16, 6),
    new THREE.MeshBasicMaterial({ color: 0x2a2833 })
  );
  cabo.position.y = R + 8;
  globo.add(cabo);
}
cena.add(globo);

const luzA = new THREE.PointLight(COR.lima, 70, 0, 2);
luzA.position.set(-4, 7, 6);
const luzB = new THREE.PointLight(COR.cobalto, 110, 0, 2);
luzB.position.set(9, 1, 5);
cena.add(luzA, luzB);

/* ---- partículas de luz desfocadas ---- */
const poeira = (() => {
  const N = 110;
  const pos = new Float32Array(N * 3);
  const cores = new Float32Array(N * 3);
  const tam = new Float32Array(N);
  const c = new THREE.Color();
  const tons = [COR.lima, COR.cobalto, 0xffffff, COR.anil];
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (sorte() - 0.5) * 34;
    pos[i * 3 + 1] = sorte() * 16 - 4;
    pos[i * 3 + 2] = -14 + sorte() * 18;
    c.set(tons[i % tons.length]).toArray(cores, i * 3);
    tam[i] = 0.35 + sorte() * 1.1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aCor", new THREE.BufferAttribute(cores, 3));
  g.setAttribute("aTam", new THREE.BufferAttribute(tam, 1));
  const p = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uEscala: { value: 1 }, uTempo: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCor; attribute float aTam;
        uniform float uEscala; uniform float uTempo;
        varying vec3 vCor; varying float vBrilho;
        void main() {
          vCor = aCor;
          vec3 p = position;
          p.y = mod(p.y + 4.0 + uTempo * (0.12 + aTam * 0.1), 16.0) - 4.0;
          p.x += sin(uTempo * 0.3 + position.y * 2.0) * 0.4;
          vBrilho = 0.45 + 0.4 * sin(uTempo * 1.4 + position.x * 3.1);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aTam * uEscala / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCor; varying float vBrilho;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vBrilho;
          gl_FragColor = vec4(vCor * a * 0.6, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  p.frustumCulled = false;
  cena.add(p);
  return p;
})();

/* ---- pós-processamento: brilho de neon ---- */
const alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: celular ? 0 : 4 });
const composer = new EffectComposer(renderer, alvo);
composer.addPass(new RenderPass(cena, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.7, 0.62);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---- tamanho e enquadramento ---- */
let largura = 0;
let altura = 0;
let retrato = false;
function ajustar() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  // no celular a barra de endereço muda a altura o tempo todo: ignora saltos pequenos
  if (w === largura && Math.abs(h - altura) < 120) return;
  largura = w;
  altura = h;
  retrato = w / h < 1;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = retrato ? 52 : 42;
  camera.updateProjectionMatrix();
  poeira.material.uniforms.uEscala.value = h * renderer.getPixelRatio() * 0.5;

  // em tela estreita o globo e os cubos se juntam no alto, acima do texto
  const meia = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 12 * camera.aspect;
  const aperto = Math.min(1, meia / 8.2);
  cubos.forEach((c) => {
    c.bx = c.x * aperto;
    c.by = retrato ? c.y * 0.75 + 3.4 : c.y;
    c.bs = c.s * (retrato ? 0.62 : Math.max(0.7, aperto));
    c.m.visible = !retrato || c.indice < 7;
  });
  GLOBO.bx = retrato ? 1.6 : GLOBO.x * aperto;
  GLOBO.by = retrato ? GLOBO.y * 0.75 + 3.6 : GLOBO.y;
  globo.scale.setScalar(retrato ? 0.62 : Math.max(0.72, aperto));
  desenhar(true);
}

/* ---- animação ---- */
const relogio = new THREE.Clock();
const mira = new THREE.Vector3();
const ponteiro = { x: 0, y: 0, sx: 0, sy: 0 };
let tempo = 0;
let rolagem = 0;

addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType !== "mouse") return;
    ponteiro.x = e.clientX / innerWidth - 0.5;
    ponteiro.y = e.clientY / innerHeight - 0.5;
  },
  { passive: true }
);

function desenhar(forcar) {
  const r = abre.getBoundingClientRect();
  const alvoRolagem = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
  rolagem = forcar || semMovimento ? alvoRolagem : rolagem + (alvoRolagem - rolagem) * 0.09;
  const suave = rolagem * rolagem * (3 - 2 * rolagem);

  ponteiro.sx += (ponteiro.x - ponteiro.sx) * 0.05;
  ponteiro.sy += (ponteiro.y - ponteiro.sy) * 0.05;

  camera.position.set(ponteiro.sx * 1.4, 3 - ponteiro.sy * 0.8, 12 + suave * 1.5);
  mira.set(ponteiro.sx * 0.4, 3, 0);
  camera.lookAt(mira);

  const batida = (tempo * BPM) / 60;
  const pulso = 1 - (batida % 1); // 1 na batida, cai até a próxima

  // os cubos flutuam, giram devagar e sobem em velocidades diferentes conforme a página rola
  cubos.forEach((c) => {
    const prof = 1 + (c.z + 6) * 0.09;
    c.m.position.set(
      c.bx + Math.sin(tempo * 0.21 + c.fase) * 0.18,
      c.by + Math.sin(tempo * 0.33 + c.fase * 2.0) * 0.24 + suave * 3.2 * prof,
      c.z
    );
    c.m.rotation.x = c.fase + tempo * c.giro.x;
    c.m.rotation.y = c.fase * 1.7 + tempo * c.giro.y;
    c.m.rotation.z = c.fase * 0.6 + tempo * c.giro.z;
    c.m.scale.setScalar(c.bs * (1 + pulso * pulso * 0.018));
  });

  globo.position.set(GLOBO.bx, GLOBO.by + Math.sin(tempo * 0.3) * 0.07 + suave * 3.2, 0);
  globo.rotation.y = tempo * 0.24;

  leques.forEach(({ mat, feixes, base, cor, fase }) => {
    const abertura = 0.06 + 0.05 * (0.5 + 0.5 * Math.sin(tempo * 0.5 + fase));
    const varre = Math.sin(tempo * 0.27 + fase) * 0.14;
    feixes.forEach((f, i) => {
      f.rotation.z = base + varre + (i - (feixes.length - 1) / 2) * abertura;
    });
    mat.color.copy(cor).multiplyScalar(1.0 + pulso * 0.9);
  });

  nevoa.material.uniforms.uTempo.value = tempo;
  nevoa.material.uniforms.uPulso.value = pulso;
  poeira.material.uniforms.uTempo.value = tempo;

  composer.render();
}

// aparelho fraco: se os primeiros quadros saem lentos, reduz a qualidade em etapas
let nivel = 0;
let somaDt = 0;
let amostras = 0;
function medir(bruto) {
  if (nivel > 2 || bruto > 0.25) return; // aba em segundo plano não conta
  somaDt += bruto;
  if (++amostras < (celular ? 40 : 80)) return;
  const media = somaDt / amostras;
  somaDt = 0;
  amostras = 0;
  if (media < 1 / 34) return;
  nivel++;
  if (nivel === 1) {
    renderer.setPixelRatio(1);
    largura = 0;
    ajustar();
  } else if (nivel === 2) {
    bloom.enabled = false;
  } else {
    geloBarato();
  }
}
// gelo "barato": sem refração de verdade
function geloBarato() {
  gelo.transmission = 0;
  gelo.transparent = true;
  gelo.opacity = 0.42;
  gelo.needsUpdate = true;
}
if (celular) {
  geloBarato();
  nivel = 1; // resolução já está em 1; se ainda ficar lento, o próximo passo desliga o brilho
}

// só anima enquanto a abertura está na tela
let visivel = true;
let rodando = false;
function laco() {
  if (!visivel || document.hidden) {
    rodando = false;
    return;
  }
  requestAnimationFrame(laco);
  const bruto = relogio.getDelta();
  medir(bruto);
  tempo += Math.min(bruto, 0.1);
  desenhar(false);
}
function acordar() {
  if (rodando || semMovimento || !visivel || document.hidden) return;
  rodando = true;
  relogio.getDelta();
  requestAnimationFrame(laco);
}

new ResizeObserver(ajustar).observe(canvas);
ajustar();
raiz.classList.add("com-3d");

new IntersectionObserver((es) => {
  visivel = es[0].isIntersecting;
  acordar();
}).observe(abre);
document.addEventListener("visibilitychange", acordar);

if (semMovimento) {
  tempo = 3.2;
  desenhar(true);
  addEventListener("scroll", () => visivel && desenhar(true), { passive: true });
} else {
  acordar();
}
