//Leitor de vídeo
const $ = id => document.getElementById(id);
const video = $('video');
const corpo = document.body;

const ICONES = {
  reproduzir: 'M7 4.5v15L19.5 12z',
  pausa: 'M6.5 4.5h4v15h-4zm7 0h4v15h-4z',
  comSom: 'M4 9h4l5-4v14l-5-4H4zm12.5 3a4 4 0 0 0-2-3.5v7a4 4 0 0 0 2-3.5zm-2-7.7v2.1a7 7 0 0 1 0 11.2v2.1a9 9 0 0 0 0-15.4z',
  semSom: 'M4 9h4l5-4v14l-5-4H4zm11.6.4L17.2 11l1.6-1.6 1.4 1.4-1.6 1.6 1.6 1.6-1.4 1.4-1.6-1.6-1.6 1.6-1.4-1.4 1.6-1.6-1.6-1.6z',
};

const DURACAO_FRAME = 14 / 24; //cerca de uma frame do stop motion

let aArrastar = false;
let temporizadorParado;

//desenho a cada imagem do vídeo 
const pedirProxima = 'requestVideoFrameCallback' in HTMLVideoElement.prototype
  ? () => video.requestVideoFrameCallback(aCadaImagem)
  : () => requestAnimationFrame(aCadaImagem);

function aCadaImagem() {
  Efeito.desenhar(video);
  atualizarTempo();
  pedirProxima();
}

//Interface
function formatarTempo(t) {
  t = Math.max(0, t || 0);
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}

//ligar linha do tempo a arrastar
function atualizarTempo() {
  const linha = $('linha-tempo');
  if (!aArrastar) linha.value = video.currentTime;
  $('tempo-atual').textContent = formatarTempo(+linha.value);
  linha.style.setProperty('--progresso', linha.value / linha.max * 100 + '%');
}

function atualizarDuracao() {
  if (!isFinite(video.duration)) return;
  $('linha-tempo').max = video.duration;
  $('tempo-total').textContent = formatarTempo(video.duration);
  atualizarTempo();
}

function atualizarBotaoReproduzir() {
  const pausado = video.paused;
  corpo.classList.toggle('pausado', pausado);
  $('icone-reproduzir').setAttribute('d', pausado ? ICONES.reproduzir : ICONES.pausa);
  $('reproduzir').setAttribute('aria-label', pausado ? 'Reproduzir' : 'Pausa');
  if (pausado) texturaAoCalhas($('topo'), texturasBarra);
  mostrarControlos();
}

function atualizarBotaoSom() {
  $('icone-som').setAttribute('d', video.muted ? ICONES.semSom : ICONES.comSom);
  $('som').setAttribute('aria-label', video.muted ? 'Pôr o som' : 'Tirar o som');
}

function reproduzirOuPausar() {
  if (video.paused) {
    corpo.classList.remove('inicio');
    video.play();
  } else {
    video.pause();
  }
}

function mostrarControlos() { //2,5 s sem mexer no rato
  corpo.classList.remove('parado');
  clearTimeout(temporizadorParado);
  if (!video.paused) temporizadorParado = setTimeout(() => corpo.classList.add('parado'), 2500);
}

function irPara(t) {
  video.currentTime = Math.max(0, Math.min(video.duration || 0, t));
  corpo.classList.remove('inicio');
  atualizarTempo();
}

function mostrarAviso(texto) {
  const aviso = $('aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  setTimeout(() => { aviso.hidden = true; }, 12000);
}


//Texturas 
//carrega 4 imagens de cada vez, por ordem aleatória; cada uma entra na lista
//assim que chega e o efeito começa logo com a primeira
function carregarPasta(pasta, quantas, ext, lista) {
  const numeros = Array.from({ length: quantas }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  return new Promise(primeira => {
    let ativas = 0;
    function seguinte() {
      if (!numeros.length) { if (ativas === 0) primeira(lista.length); return; }
      const img = new Image();
      img.src = `${pasta}/${numeros.pop()}.${ext}`;
      ativas++;
      img.decode()
        .then(() => { lista.push(img); primeira(lista.length); }, () => {})
        .finally(() => { ativas--; seguinte(); });
    }
    for (let i = 0; i < 4; i++) seguinte();
  });
}

const texturasBarra = [];

// põe uma das imagens no fundo de um elemento
function texturaAoCalhas(el, imagens) {
  if (!imagens.length) return;
  let nova;
  do nova = imagens[Math.floor(Math.random() * imagens.length)].src;
  while (nova === el.dataset.textura && imagens.length > 1);
  el.dataset.textura = nova;
  el.style.backgroundImage = `url("${nova}")`;
}

//triângulo - pausa
const triangulo = $('triangulo');
const texTriangulo = triangulo.querySelector('.textura');
const aoCalhas = (de, ate) => de + Math.random() * (ate - de);
const passosPorAbanao = Math.round(TRIANGULO_ABANAO / TRIANGULO_PASSO);
let passo = 0;

//treme e as pontas mudam
function tremerTriangulo() {
  if (!video.paused) return;   //escondido
  //enquanto as texturas carregam, o triângulo e a barra recebem a primeira que houver
  if (!texTriangulo.dataset.textura) texturaAoCalhas(texTriangulo, Efeito.texturas);
  if (!$('topo').dataset.textura) texturaAoCalhas($('topo'), texturasBarra);
  passo++;
  const abanao = passosPorAbanao > 0 && passo % passosPorAbanao < 3; 
  const rodar = abanao ? (passo % 2 ? 7 : -7) : aoCalhas(-2, 2);
  const crescer = abanao ? 1.07 : 1;
  triangulo.style.transform =
    `rotate(${rodar}deg) scale(${crescer}) translate(${aoCalhas(-3, 3)}px, ${aoCalhas(-3, 3)}px)`;

  const p = () => aoCalhas(0, 4).toFixed(1);   // quanto cada ponta entra para dentro, em %
  texTriangulo.style.clipPath = `polygon(${p()}% ${p()}%, ${100 - p()}% ${50 + aoCalhas(-2, 2)}%, ${p()}% ${100 - p()}%)`;
}

setInterval(tremerTriangulo, TRIANGULO_PASSO * 1000);
setInterval(() => { if (video.paused) texturaAoCalhas(texTriangulo, Efeito.texturas); }, TRIANGULO_TEXTURA * 1000);

//Eventos 
triangulo.addEventListener('click', reproduzirOuPausar);
$('capa').addEventListener('click', reproduzirOuPausar);
$('reproduzir').addEventListener('click', reproduzirOuPausar);
$('palco').addEventListener('click', reproduzirOuPausar);
$('som').addEventListener('click', () => { video.muted = !video.muted; });

$('ecra-inteiro').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
if (!document.fullscreenEnabled) $('ecra-inteiro').style.display = 'none';

$('linha-tempo').addEventListener('input', e => { aArrastar = true; irPara(+e.target.value); });
$('linha-tempo').addEventListener('change', () => { aArrastar = false; });

video.addEventListener('play', atualizarBotaoReproduzir);
video.addEventListener('pause', atualizarBotaoReproduzir);
video.addEventListener('ended', () => {   //no fim, volta à capa
  video.currentTime = 0;
  corpo.classList.add('inicio');
  atualizarBotaoReproduzir();
});
video.addEventListener('volumechange', atualizarBotaoSom);
video.addEventListener('durationchange', atualizarDuracao);
video.addEventListener('loadeddata', () => Efeito.desenhar(video));
video.addEventListener('seeked', () => Efeito.desenhar(video));   // em pausa não chegam imagens novas

['mousemove', 'pointerdown', 'touchstart'].forEach(e => addEventListener(e, mostrarControlos, { passive: true }));

//controlos teclado
addEventListener('keydown', e => {
  if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
  const tecla = e.key.toLowerCase();
  if (tecla === ' ' || tecla === 'k') { e.preventDefault(); reproduzirOuPausar(); }
  else if (tecla === 'arrowright') { e.preventDefault(); irPara(video.currentTime + (e.shiftKey ? 5 : DURACAO_FRAME)); }
  else if (tecla === 'arrowleft')  { e.preventDefault(); irPara(video.currentTime - (e.shiftKey ? 5 : DURACAO_FRAME)); }
  else if (tecla === 'm') video.muted = !video.muted;
  else if (tecla === 'f') $('ecra-inteiro').click();
  mostrarControlos();
});

//arranque
atualizarBotaoSom();
if (video.readyState >= 1) atualizarDuracao();
aCadaImagem();   //vídeo é desenhado e texturas quando estiverem carregadas

carregarPasta('texturas-barra', 5, 'jpg', texturasBarra);

(async () => {
  const numTexturas = await carregarPasta('texturas', 68, 'jpeg', Efeito.texturas);
  if (video.readyState < 2) await new Promise(ok => video.addEventListener('loadeddata', ok, { once: true }));

  const funciona = numTexturas > 0 && Efeito.podeLerVideo(video);
  Efeito.ativar(funciona);
  if (!funciona && location.protocol === 'file:') {
    mostrarAviso('Aberta como ficheiro a página não consegue ler o vídeo e fica sem texturas. Abrir online');
  }
  Efeito.desenhar(video);
})();
