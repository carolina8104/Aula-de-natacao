// =====================================================================
//  Leitor de vídeo: botões, linha do tempo, teclado e arranque.
// =====================================================================

const $ = id => document.getElementById(id);
const video = $('video');
const corpo = document.body;

const ICONES = {
  reproduzir: 'M7 4.5v15L19.5 12z',
  pausa: 'M6.5 4.5h4v15h-4zm7 0h4v15h-4z',
  comSom: 'M4 9h4l5-4v14l-5-4H4zm12.5 3a4 4 0 0 0-2-3.5v7a4 4 0 0 0 2-3.5zm-2-7.7v2.1a7 7 0 0 1 0 11.2v2.1a9 9 0 0 0 0-15.4z',
  semSom: 'M4 9h4l5-4v14l-5-4H4zm11.6.4L17.2 11l1.6-1.6 1.4 1.4-1.6 1.6 1.6 1.6-1.4 1.4-1.6-1.6-1.6 1.6-1.4-1.4 1.6-1.6-1.6-1.6z',
};

const DURACAO_FRAME = 14 / 24;   // cerca de uma frame do stop motion, em segundos

let aArrastar = false;
let temporizadorParado;


// ---------- desenho a cada imagem do vídeo ----------

const temCallbackFrames = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

function aCadaImagem() {
  Efeito.desenhar(video);
  atualizarTempo();
  video.requestVideoFrameCallback(aCadaImagem);
}

function aCadaRefresh() {   // alternativa para browsers sem requestVideoFrameCallback
  Efeito.desenhar(video);
  atualizarTempo();
  requestAnimationFrame(aCadaRefresh);
}


// ---------- interface ----------

function formatarTempo(t) {
  t = Math.max(0, t || 0);
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}

function atualizarTempo() {
  const total = video.duration || 0, t = video.currentTime;
  $('tempo-atual').textContent = formatarTempo(t);
  if (!aArrastar) {
    $('linha-tempo').value = t;
    $('linha-tempo').style.setProperty('--progresso', (total ? t / total * 100 : 0) + '%');
  }
}

function atualizarDuracao() {
  if (!isFinite(video.duration)) return;
  $('linha-tempo').max = video.duration;
  $('tempo-total').textContent = formatarTempo(video.duration);
  atualizarTempo();
}

function atualizarBotaoReproduzir() {
  const pausado = video.paused;
  $('icone-reproduzir').setAttribute('d', pausado ? ICONES.reproduzir : ICONES.pausa);
  $('reproduzir').setAttribute('aria-label', pausado ? 'Reproduzir' : 'Pausa');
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

// mostra os controlos e esconde-os de novo passados 2,5 s sem mexer no rato
function mostrarControlos() {
  corpo.classList.remove('parado');
  clearTimeout(temporizadorParado);
  if (!video.paused) temporizadorParado = setTimeout(() => corpo.classList.add('parado'), 2500);
}

function irPara(t) {
  video.currentTime = Math.max(0, Math.min(video.duration || 0, t));
  corpo.classList.remove('inicio');
  atualizarTempo();
  if (!temCallbackFrames) Efeito.desenhar(video);
}

function mostrarAviso(texto) {
  const aviso = $('aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  setTimeout(() => { aviso.hidden = true; }, 12000);
}


// ---------- eventos ----------

$('botao-inicio').addEventListener('click', reproduzirOuPausar);
$('reproduzir').addEventListener('click', reproduzirOuPausar);
$('palco').addEventListener('click', reproduzirOuPausar);
$('som').addEventListener('click', () => { video.muted = !video.muted; });

$('ecra-inteiro').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
if (!document.fullscreenEnabled) $('ecra-inteiro').style.display = 'none';

$('linha-tempo').addEventListener('input', e => {
  aArrastar = true;
  const t = +e.target.value;
  $('linha-tempo').style.setProperty('--progresso', t / (video.duration || 1) * 100 + '%');
  $('tempo-atual').textContent = formatarTempo(t);
  irPara(t);
});
$('linha-tempo').addEventListener('change', () => { aArrastar = false; });

video.addEventListener('play', atualizarBotaoReproduzir);
video.addEventListener('pause', atualizarBotaoReproduzir);
video.addEventListener('ended', () => { video.currentTime = 0; atualizarBotaoReproduzir(); });
video.addEventListener('volumechange', atualizarBotaoSom);
video.addEventListener('loadedmetadata', atualizarDuracao);
video.addEventListener('durationchange', atualizarDuracao);
video.addEventListener('loadeddata', () => Efeito.desenhar(video));
video.addEventListener('seeked', () => { if (!temCallbackFrames || video.paused) Efeito.desenhar(video); });

['mousemove', 'pointerdown', 'touchstart'].forEach(e => addEventListener(e, mostrarControlos, { passive: true }));

// teclado: espaço pausa, setas andam uma frame (com Shift, 5 s), M tira o som, F ecrã inteiro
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


// ---------- arranque ----------

atualizarBotaoSom();
if (video.readyState >= 1) atualizarDuracao();

(async () => {
  let numTexturas = 0;
  try { numTexturas = await Efeito.carregarTexturas(); } catch (e) { console.warn(e); }

  $('botao-inicio').disabled = false;
  if (temCallbackFrames) video.requestVideoFrameCallback(aCadaImagem);
  else requestAnimationFrame(aCadaRefresh);

  if (video.readyState < 2) await new Promise(ok => video.addEventListener('loadeddata', ok, { once: true }));

  const funciona = numTexturas > 0 && Efeito.podeLerVideo(video);
  Efeito.ativar(funciona);
  if (!funciona) {
    mostrarAviso(location.protocol === 'file:'
      ? 'Aberta como ficheiro, a página não consegue ler o vídeo, por isso vês só o vídeo sem texturas. Abre-a online (por exemplo, no GitHub Pages).'
      : 'Não foi possível carregar as texturas da pasta "texturas".');
  }
  Efeito.desenhar(video);
})();
