const Efeito = (() => {

  const L = 1920, A = 1080; // resolução 

  function novoCanvas(w, h, paraLer = false) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: paraLer });
  }

  const tela = document.getElementById('tela');
  tela.width = L;
  tela.height = A;
  const ctx = tela.getContext('2d', { alpha: false });

  const leitura = novoCanvas(L, A, true); //medir a cor
  const mini    = novoCanvas(48, 27, true); //comparar
  const sombras = novoCanvas(L, A); //sombra original
  const mascara = novoCanvas(L, A); //forma de uma zona
  const recorte = novoCanvas(L, A); //textura de uma zona
  const camada  = novoCanvas(L, A); //todas as texturas da imagem atual

  //zona de cada píxel (0 = nenhuma) 
  const zonaDe   = new Int32Array(L * A); //para ser mais rápido que um array
  const anterior = new Int32Array(L * A); 
  const pilha    = new Int32Array(L * A);

  const texturas = []; //pasta texturas
  let zonas = [];
  let ativo = false;
  let miniAnterior = null;
  let numImagem = 0; //frames do stop motion (saltos)
  let proximoClique = 0; 

  //quanto escurecer a textura (0 a 255)
  function brilhoDaSombra(lum) {
    const luz = lum / 170;//1 = luminosidade "normal"
    const naSombra = luz;
    const noResto = 0.72 + 0.28 * Math.min(1.4, luz);
    const resto = Math.min(1, Math.max(0, (lum - 35) / 40));   

    const brilho = naSombra * (1 - resto) + noResto * resto;
    return Math.round(255 * Math.min(1, brilho));
  }

  //brilho da textura para cada luminosidade 
  const SOMBRA = Array.from({ length: 256 }, (_, lum) => brilhoDaSombra(lum));

  //compara com mini do vídeo com a anterior
  function imagemMudou(video) {
    mini.drawImage(video, 0, 0, 48, 27);
    const d = mini.getImageData(0, 0, 48, 27).data;
    let diferenca = 0;
    if (miniAnterior) {
      for (let i = 0; i < d.length; i += 4) {
        diferenca += Math.abs(d[i] - miniAnterior[i]) + Math.abs(d[i + 1] - miniAnterior[i + 1]);
      }
    }
    const mudou = !miniAnterior || diferenca / (48 * 27) > 3;
    miniAnterior = d;
    return mudou;
  }

  //encontra as zonas da imagem atual
  function analisar(video) {
    leitura.drawImage(video, 0, 0, L, A);
    const px = leitura.getImageData(0, 0, L, A).data;

    //que píxeis têm cor e a luz e sombra de cada um
    anterior.set(zonaDe);
    const imgSombras = sombras.createImageData(L, A);
    const cinza = imgSombras.data;
    for (let i = 0, j = 0; i < L * A; i++, j += 4) {
      const r = px[j], g = px[j + 1], b = px[j + 2];
      const maior = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const menor = r < g ? (r < b ? r : b) : (g < b ? g : b);
      zonaDe[i] = maior - menor >= LIMIAR ? -1 : 0;
      const luminosidade = (r * 77 + g * 151 + b * 28) >> 8;   //30% vermelho, 59% verde, 11% azul
      const brilho = SOMBRA[luminosidade];
      cinza[j] = brilho;       // vermelho
      cinza[j + 1] = brilho;   // verde
      cinza[j + 2] = brilho;   // azul
      cinza[j + 3] = 255;      // opacidade total
    }
    sombras.putImageData(imgSombras, 0, 0);

    //junta os píxeis com cor que se tocam em zonas 
    const antigas = zonas;
    zonas = [];
    for (let i = 0; i < L * A; i++) {
      if (zonaDe[i] !== -1) continue;
      const id = zonas.length + 1;
      const z = { n: 0, x0: L, y0: A, x1: 0, y1: 0 };
      const votos = new Map();   //quantos píxeis tinha cada zona antiga 
      let topo = 0;
      const juntar = k => { if (zonaDe[k] === -1) { zonaDe[k] = id; pilha[topo++] = k; } };
      juntar(i);
      while (topo) {
        const j = pilha[--topo], x = j % L, y = (j / L) | 0;
        z.n++;
        if (x < z.x0) z.x0 = x;
        if (x > z.x1) z.x1 = x;
        if (y < z.y0) z.y0 = y;
        if (y > z.y1) z.y1 = y;
        if (anterior[j] > 0) votos.set(anterior[j], (votos.get(anterior[j]) || 0) + 1);
        if (x > 0) juntar(j - 1);
        if (x < L - 1) juntar(j + 1);
        if (y > 0) juntar(j - L);
        if (y < A - 1) juntar(j + L);
      }

      //fica como a zona antiga com que mais se sobrepõe 
      let maisVotos = 0, herdada = -1;
      votos.forEach((v, k) => {
        if (v > maisVotos) { maisVotos = v; herdada = antigas[k - 1].textura; }
      });
      z.textura = z.n < MIN_ZONA ? -1 : herdada;
      zonas.push(z);
    }
  }

  //clique simulado escolhe um ponto ao calhas e troca a zona que lá está
  function clicar() {
    for (let tentativa = 0; tentativa < 50; tentativa++) {
      const z = zonas[zonaDe[Math.floor(Math.random() * L * A)] - 1];
      if (!z || z.n < MIN_ZONA) continue;
      z.textura = z.textura < 0 ? Math.floor(Math.random() * texturas.length) : -1;
      return;
    }
  }

  function pintarCamada() {   //desenha a textura de cada zona na camada
    camada.clearRect(0, 0, L, A);
    const salto = ((numImagem % 3) - 1) * TREMOR;   // -TREMOR, 0, +TREMOR, ...
    zonas.forEach((z, n) => {
      if (z.textura < 0) return;
      const x = z.x0, y = z.y0, w = z.x1 - z.x0 + 1, h = z.y1 - z.y0 + 1;

      // forma da zona
      const imgMascara = mascara.createImageData(w, h), m = imgMascara.data;
      for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
          if (zonaDe[(y + yy) * L + x + xx] === n + 1) m[(yy * w + xx) * 4 + 3] = 255;
        }
      }
      mascara.putImageData(imgMascara, x, y);

      //textura a cobrir a zona escurecida pelas sombras e recortada 
      const tex = texturas[z.textura];
      const escala = Math.max(w / tex.width, h / tex.height) * 1.08;
      const tw = tex.width * escala, th = tex.height * escala;
      recorte.globalCompositeOperation = 'copy';
      recorte.drawImage(tex, x + (w - tw) / 2 + salto, y + (h - th) / 2 - salto, tw, th);
      recorte.globalCompositeOperation = 'multiply';
      recorte.drawImage(sombras.canvas, x, y, w, h, x, y, w, h);
      recorte.globalCompositeOperation = 'destination-in';
      recorte.drawImage(mascara.canvas, x, y, w, h, x, y, w, h);
      camada.drawImage(recorte.canvas, x, y, w, h, x, y, w, h);
    });
  }

  // interface
  function podeLerVideo(video) {
    try {
      leitura.drawImage(video, 0, 0, L, A);
      leitura.getImageData(0, 0, 1, 1);
      return true;
    } catch (_) {
      return false; //página como ficheiro local
    }
  }

  function ativar(sim) { ativo = sim; }

  function desenhar(video) {
    if (video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, L, A);
    if (!ativo || !texturas.length) return;

    let repintar = false;
    if (imagemMudou(video)) {
      numImagem++;
      analisar(video);
      repintar = true;
    }

    // clica independentemente de a imagem ter mudado
    const t = video.currentTime;
    if (CLIQUE_A_CADA > 0) {
      if (proximoClique - t > 2 * CLIQUE_A_CADA || t - proximoClique > 1) proximoClique = t;
      while (t >= proximoClique) {
        clicar();
        repintar = true;
        proximoClique += CLIQUE_A_CADA * (0.3 + Math.random() * 1.4);   // em média, CLIQUE_A_CADA
      }
    }

    if (repintar) pintarCamada();
    ctx.drawImage(camada.canvas, 0, 0);
  }

  return { texturas, podeLerVideo, ativar, desenhar };
})();
