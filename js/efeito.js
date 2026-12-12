//  Efeito das texturas
//   1. marca os píxeis que têm cor (o resto do vídeo é preto e branco);
//   2. junta os píxeis que se tocam em zonas e tapa os buracos pequenos;
//   3. dá a cada zona uma textura da pasta "texturas", sorteada de novo em
//      cada frame, e desenha-a por cima do vídeo com a luz e a sombra do original.

const Efeito = (() => {

  // tamanhos 
  const FINAL_L = 1920, FINAL_A = 1080;   // resolução do desenho
  const COR_L = 960,    COR_A = 540;      // resolução a que se mede a cor (contornos)
  const GRELHA_L = 480, GRELHA_A = 270;   // grelha onde se juntam as zonas

  // telas de trabalho 
  const tela = document.getElementById('tela');
  tela.width = FINAL_L;
  tela.height = FINAL_A;
  const ctx = tela.getContext('2d', { alpha: false });

  function novaTela(l, a) {
    const c = document.createElement('canvas');
    c.width = l;
    c.height = a;
    return c.getContext('2d', { willReadFrequently: true });
  }

  const leitura   = novaTela(COR_L, COR_A);     // imagem do vídeo, para medir a cor
  const miniatura = novaTela(48, 27);           // para saber se a imagem mudou
  const mascara   = novaTela(COR_L, COR_A);     // forma de uma zona
  const uniao     = novaTela(COR_L, COR_A);     // forma de todas as zonas com textura
  const sombras   = novaTela(COR_L, COR_A);     // luz e sombra do original, em cinzento
  const temp      = novaTela(FINAL_L, FINAL_A); // textura de uma zona, já recortada
  const camada    = novaTela(FINAL_L, FINAL_A); // todas as texturas da imagem atual

  // estado 
  const temCor = new Uint8Array(COR_L * COR_A);       // 1 se o píxel tem cor
  const zonaDe = new Int32Array(COR_L * COR_A);       // número da zona de cada píxel (0 = nenhuma)
  const celula = new Int32Array(GRELHA_L * GRELHA_A); // grelha usada para juntar as zonas
  const pilha  = new Int32Array(GRELHA_L * GRELHA_A);

  let texturas = [];
  let zonas = [];
  let numImagem = -1;     // conta as imagens do stop motion
  let inicioImagem = 0;   // momento em que a imagem atual começou
  let tempoAnterior = 0;  // momento do último desenho
  let tempoSalto = -1;    // momento para onde se saltou pela última vez
  let miniAnterior = null;
  let camadaDaImagem = -1; // imagem para a qual a camada já foi desenhada


  // utilidades 
  function carregarImagem(src) {
    return new Promise((ok, erro) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = erro;
      img.src = src;
    });
  }

  // quanto escurecer a textura num píxel com esta luminosidade (0 a 1)
  function sombra(l) {
    const mistura = Math.max(0, Math.min(1, (l - 35) / 40));
    return Math.min(1, (1 - mistura) * l / 170 + mistura * (.72 + .28 * Math.min(1.4, l / 170)));
  }


  // texturas
  async function carregarTexturas() {
    for (let n = 1; n <= MAX_TEXTURAS; n++) {
      let img = null;
      for (const ext of ['jpg', 'png', 'webp', 'jpeg']) {
        try { img = await carregarImagem(`texturas/${n}.${ext}`); break; } catch (_) {}
      }
      if (!img) break;
      texturas.push(img);
    }
    return texturas.length;
  }


  // encontrar as zonas

  // compara se o video mudou
  function imagemMudou(video) {
    miniatura.drawImage(video, 0, 0, 48, 27);
    const d = miniatura.getImageData(0, 0, 48, 27).data;
    let diferenca = 0;
    if (miniAnterior) {
      for (let i = 0; i < d.length; i += 4) {
        diferenca += Math.abs(d[i] - miniAnterior[i]) + Math.abs(d[i + 1] - miniAnterior[i + 1]);
      }
    }
    const mudou = !miniAnterior || diferenca / (48 * 27) > 3;
    miniAnterior = d.slice();
    return mudou;
  }

  // preenche a grelha a partir de "inicio", trocando o valor "alvo" por "id"
  function preencher(inicio, alvo, id, porCelula) {
    let topo = 0, total = 0;
    pilha[topo++] = inicio;
    celula[inicio] = id;
    while (topo) {
      const j = pilha[--topo], x = j % GRELHA_L, y = (j / GRELHA_L) | 0;
      total++;
      if (porCelula) porCelula(j, x, y);
      if (x > 0            && celula[j - 1] === alvo)        { celula[j - 1] = id;        pilha[topo++] = j - 1; }
      if (x < GRELHA_L - 1 && celula[j + 1] === alvo)        { celula[j + 1] = id;        pilha[topo++] = j + 1; }
      if (y > 0            && celula[j - GRELHA_L] === alvo) { celula[j - GRELHA_L] = id; pilha[topo++] = j - GRELHA_L; }
      if (y < GRELHA_A - 1 && celula[j + GRELHA_L] === alvo) { celula[j + GRELHA_L] = id; pilha[topo++] = j + GRELHA_L; }
    }
    return total;
  }

  function analisar(video) {
    // cor e sombras de cada píxel
    leitura.drawImage(video, 0, 0, COR_L, COR_A);
    const px = leitura.getImageData(0, 0, COR_L, COR_A).data;
    const imgSombras = sombras.createImageData(COR_L, COR_A), s = imgSombras.data;
    for (let i = 0, j = 0; i < COR_L * COR_A; i++, j += 4) {
      const r = px[j], g = px[j + 1], b = px[j + 2];
      temCor[i] = Math.max(r, g, b) - Math.min(r, g, b) >= LIMIAR ? 1 : 0;
      s[j] = s[j + 1] = s[j + 2] = sombra(r * .3 + g * .59 + b * .11) * 255;
      s[j + 3] = 255;
    }
    sombras.putImageData(imgSombras, 0, 0);

    // grelha: uma célula tem cor se pelo menos 2 dos seus 4 píxeis tiverem (-1 = por juntar)
    for (let y = 0; y < GRELHA_A; y++) {
      for (let x = 0; x < GRELHA_L; x++) {
        const i = y * 2 * COR_L + x * 2;
        const n = temCor[i] + temCor[i + 1] + temCor[i + COR_L] + temCor[i + COR_L + 1];
        celula[y * GRELHA_L + x] = n >= 2 ? -1 : 0;
      }
    }

    // juntar as células com cor que se tocam em zonas (1, 2, 3, ...)
    zonas = [];
    for (let i = 0; i < GRELHA_L * GRELHA_A; i++) {
      if (celula[i] !== -1) continue;
      const z = { n: 0, r: 0, g: 0, b: 0, x0: GRELHA_L, y0: GRELHA_A, x1: 0, y1: 0 };
      const id = zonas.push(z);
      preencher(i, -1, id, (j, x, y) => {
        const q = (y * 2 * COR_L + x * 2) * 4;
        z.n++; z.r += px[q]; z.g += px[q + 1]; z.b += px[q + 2];
        if (x < z.x0) z.x0 = x; if (x > z.x1) z.x1 = x;
        if (y < z.y0) z.y0 = y; if (y > z.y1) z.y1 = y;
      });
    }

    // buracos: tudo o que não tem cor e não toca na margem está rodeado por uma zona;
    //    os pequenos passam a fazer parte dessa zona
    const FORA = -2;
    for (let x = 0; x < GRELHA_L; x++) {
      const baixo = (GRELHA_A - 1) * GRELHA_L + x;
      if (!celula[x]) preencher(x, 0, FORA);
      if (!celula[baixo]) preencher(baixo, 0, FORA);
    }
    for (let y = 0; y < GRELHA_A; y++) {
      const esq = y * GRELHA_L, dir = esq + GRELHA_L - 1;
      if (!celula[esq]) preencher(esq, 0, FORA);
      if (!celula[dir]) preencher(dir, 0, FORA);
    }
    const donoDoBuraco = new Map();
    let idBuraco = -3;
    for (let i = 0; i < GRELHA_L * GRELHA_A; i++) {
      if (celula[i] !== 0) continue;
      let vizinha = 0;
      const tamanho = preencher(i, 0, idBuraco, (j, x) => {
        if (!vizinha && x > 0 && celula[j - 1] > 0) vizinha = celula[j - 1];
      });
      donoDoBuraco.set(idBuraco, tamanho <= BURACO_MAX ? vizinha : 0);
      idBuraco--;
    }

    // zona de cada píxel, à resolução dos contornos
    for (let y = 0; y < COR_A; y++) {
      for (let x = 0; x < COR_L; x++) {
        const i = y * COR_L + x, c = celula[(y >> 1) * GRELHA_L + (x >> 1)];
        if (c > 0) zonaDe[i] = temCor[i] ? c : 0;
        else if (c < -2) zonaDe[i] = donoDoBuraco.get(c) || 0;
        else zonaDe[i] = 0;
      }
    }

    // sorteia uma textura para cada zona (as pequenas ficam com o original)
    for (const z of zonas) {
      z.textura = z.n >= MIN_ZONA ? Math.floor(Math.random() * texturas.length) : -1;
    }
  }


  // desenhar as texturas

  function desenharCamada() {
    if (camadaDaImagem === numImagem) return;     // já desenhada para esta imagem
    camadaDaImagem = numImagem;
    const escolha = zonas.map(z => z.textura);

    camada.globalCompositeOperation = 'source-over';
    camada.clearRect(0, 0, FINAL_L, FINAL_A);
    if (!escolha.some(i => i >= 0)) return;

    const tremor = ((numImagem % 3) - 1) * TREMOR * 2;
    const imgUniao = uniao.createImageData(COR_L, COR_A), u = imgUniao.data;
    let ux0 = COR_L, uy0 = COR_A, ux1 = 0, uy1 = 0;

    zonas.forEach((z, n) => {
      if (escolha[n] < 0) return;
      const id = n + 1;

      // retângulo da zona (resolução da cor)
      const x0 = z.x0 * 2, y0 = z.y0 * 2, l = (z.x1 - z.x0 + 1) * 2, a = (z.y1 - z.y0 + 1) * 2;
      ux0 = Math.min(ux0, x0); uy0 = Math.min(uy0, y0);
      ux1 = Math.max(ux1, x0 + l); uy1 = Math.max(uy1, y0 + a);

      // forma da zona
      const imgMascara = mascara.createImageData(l, a), m = imgMascara.data;
      for (let y = 0; y < a; y++) {
        const linha = (y0 + y) * COR_L + x0;
        for (let x = 0; x < l; x++) {
          if (zonaDe[linha + x] === id) { m[(y * l + x) * 4 + 3] = 255; u[(linha + x) * 4 + 3] = 255; }
        }
      }
      mascara.clearRect(0, 0, COR_L, COR_A);
      mascara.putImageData(imgMascara, x0, y0);

      // retângulo da zona na resolução final, com uma pequena margem
      const rx = Math.max(0, x0 * 2 - 4), ry = Math.max(0, y0 * 2 - 4);
      const R = [rx, ry, Math.min(FINAL_L, (x0 + l) * 2 + 4) - rx, Math.min(FINAL_A, (y0 + a) * 2 + 4) - ry];

      // textura quadrada que cobre a zona, centrada nela e com tremor
      const tex = texturas[escolha[n]], lado = Math.min(tex.width, tex.height);
      const tam = Math.max(l, a) * 2 * 1.08;
      const cx = (x0 + l / 2) * 2 + tremor, cy = (y0 + a / 2) * 2 - tremor;
      temp.globalCompositeOperation = 'source-over';
      temp.clearRect(...R);
      temp.save();
      temp.beginPath(); temp.rect(...R); temp.clip();
      temp.drawImage(tex, (tex.width - lado) / 2, (tex.height - lado) / 2, lado, lado, cx - tam / 2, cy - tam / 2, tam, tam);
      temp.restore();

      // recorta pela forma da zona e junta à camada
      temp.globalCompositeOperation = 'destination-in';
      temp.drawImage(mascara.canvas, R[0] / 2, R[1] / 2, R[2] / 2, R[3] / 2, ...R);
      camada.drawImage(temp.canvas, ...R, ...R);
    });

    // luz e sombra do original por cima das texturas, só dentro das zonas
    uniao.putImageData(imgUniao, 0, 0, ux0, uy0, ux1 - ux0, uy1 - uy0);
    const origem = [ux0, uy0, ux1 - ux0, uy1 - uy0];
    const destino = [ux0 * 2, uy0 * 2, (ux1 - ux0) * 2, (uy1 - uy0) * 2];
    camada.globalCompositeOperation = 'multiply';
    camada.drawImage(sombras.canvas, ...origem, ...destino);
    camada.globalCompositeOperation = 'destination-in';
    camada.drawImage(uniao.canvas, ...origem, ...destino);
    camada.globalCompositeOperation = 'source-over';
  }


  // interface

  function podeLerVideo(video) {
    try {
      leitura.drawImage(video, 0, 0, COR_L, COR_A);
      leitura.getImageData(0, 0, 1, 1);
      return true;
    } catch (_) {
      return false;   // acontece quando a página é aberta como ficheiro local
    }
  }

  let ativo = false;
  function ativar(sim) { ativo = sim; }

  function desenhar(video) {
    if (video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, FINAL_L, FINAL_A);
    if (!ativo || !texturas.length) return;

    const t = video.currentTime;
    if (Math.abs(t - tempoAnterior) > 0.25) tempoSalto = t;   // a pessoa saltou para outro momento
    tempoAnterior = t;
    if (imagemMudou(video)) {
      numImagem++;
      const depoisDeSalto = t - tempoSalto < 0.1;
      inicioImagem = depoisDeSalto ? t - ORIGINAL - 0.01 : t;        // depois de um salto, a textura aparece logo
      analisar(video);
    }
    if (t - inicioImagem >= 0 && t - inicioImagem < ORIGINAL) return;   // início da frame: original
    desenharCamada();
    ctx.drawImage(camada.canvas, 0, 0);
  }

  return { carregarTexturas, podeLerVideo, ativar, desenhar };
})();