const OPENWEATHER_API_KEY = window.OPENWEATHER_API_KEY || "";

const inputCidade = document.getElementById("inputCidade");
const formPesquisa = document.getElementById("formPesquisa");
const btnPesquisar = document.getElementById("btnPesquisar");
const conteudoTempo = document.getElementById("conteudoTempo");
const containerGaleria = document.getElementById("containerGaleria");
const galeriaCidade = document.getElementById("galeriaCidade");
const semFotosMsg = document.getElementById("semFotosMsg");
const badgeGaleria = document.getElementById("badgeGaleria");
const canvasPrevisao = document.getElementById("graficoPrevisao");
const estadoPrevisao = document.getElementById("estadoPrevisao");
const elementoMapa = document.getElementById("mapaCidade");
const estadoMapa = document.getElementById("estadoMapa");
const linkMapa = document.getElementById("linkMapa");

let chartPrevisao = null;
let mapaCidade = null;
let marcadorCidade = null;
let pedidoAtual = 0;
let pesquisaManual = false;
let pesquisaEmAndamento = false;
let scrollManualDurantePesquisa = false;
let posicaoScrollPesquisa = 0;

function marcarScrollManual() {
  if (pesquisaEmAndamento) scrollManualDurantePesquisa = true;
}

function tratarTeclaDeScroll(evento) {
  const elemento = evento.target;
  if (elemento instanceof HTMLElement
    && (elemento.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(elemento.tagName))) return;
  if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(evento.key)) {
    marcarScrollManual();
  }
}

window.addEventListener("wheel", marcarScrollManual, { passive: true });
window.addEventListener("touchmove", marcarScrollManual, { passive: true });
window.addEventListener("pointerdown", marcarScrollManual, { passive: true });
window.addEventListener("keydown", tratarTeclaDeScroll);
window.addEventListener("scroll", () => {
  if (!pesquisaEmAndamento || scrollManualDurantePesquisa
    || Math.abs(window.scrollY - posicaoScrollPesquisa) < 1) return;
  window.scrollTo({ top: posicaoScrollPesquisa, left: 0, behavior: "instant" });
}, { passive: true });

function terminarPesquisa(pedido) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (pedido === pedidoAtual) pesquisaEmAndamento = false;
  }));
}

function escaparHTML(valor) {
  return String(valor).replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caractere]);
}

function urlOpenWeather(endpoint, parametros) {
  if (window.location.protocol === "file:") {
    const query = new URLSearchParams({
      ...parametros,
      units: "metric",
      lang: "pt",
      appid: OPENWEATHER_API_KEY
    });
    return `https://api.openweathermap.org/data/2.5/${endpoint}?${query}`;
  }

  const query = new URLSearchParams({ ...parametros, endpoint });
  return `/.netlify/functions/openweather?${query}`;
}

async function obterJSON(url) {
  const resposta = await fetch(url);
  let dados;
  try {
    dados = await resposta.json();
  } catch {
    throw new Error(`O serviço respondeu num formato inválido (${resposta.status}).`);
  }
  if (!resposta.ok) {
    throw new Error(dados.message || `Erro de comunicação (${resposta.status}).`);
  }
  return dados;
}

function mostrarErro(mensagem) {
  conteudoTempo.innerHTML = `
    <div class="alert alert-warning mb-0" role="alert">
      <i class="bi bi-exclamation-circle-fill me-2"></i>${escaparHTML(mensagem)}
    </div>
  `;
}

function atualizarMapa(dados) {
  if (typeof L === "undefined") {
    estadoMapa.textContent = "O mapa não está disponível neste momento. Verifique a ligação à internet.";
    return;
  }

  const { lat, lon } = dados.coord;
  const cidade = escaparHTML(dados.name);
  const pais = escaparHTML(dados.sys.country);
  const temperatura = Math.round(dados.main.temp);
  const descricao = escaparHTML(dados.weather[0].description);
  const coordenadas = [lat, lon];

  if (!mapaCidade) {
    mapaCidade = L.map(elementoMapa, {
      scrollWheelZoom: false
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(mapaCidade);
    marcadorCidade = L.marker(coordenadas).addTo(mapaCidade);
  }

  mapaCidade.setView(coordenadas, 12);
  marcadorCidade.setLatLng(coordenadas);
  marcadorCidade.bindPopup(`
    <strong>${cidade}, ${pais}</strong><br>
    ${temperatura}°C · ${descricao}
  `);
  estadoMapa.classList.add("d-none");
  linkMapa.href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`;
  linkMapa.classList.remove("d-none");
  requestAnimationFrame(() => {
    mapaCidade.invalidateSize({ pan: false });
    mapaCidade.setView(coordenadas, 12, { animate: false });
  });
}

function destruirGrafico() {
  if (chartPrevisao) {
    chartPrevisao.destroy();
    chartPrevisao = null;
  }
  estadoPrevisao.textContent = "A carregar previsão...";
  estadoPrevisao.classList.remove("d-none");
}

async function buscarDadosCidade(cidade, coordenadas = null) {
  const termo = cidade.trim();
  if (!termo && !coordenadas) return;

  const pedido = ++pedidoAtual;
  posicaoScrollPesquisa = window.scrollY;
  pesquisaEmAndamento = true;
  scrollManualDurantePesquisa = false;
  btnPesquisar.disabled = true;
  destruirGrafico();
  conteudoTempo.innerHTML = `
    <div class="spinner-border text-info" role="status" aria-label="A carregar"></div>
    <p class="mt-2 text-secondary">A procurar ${escaparHTML(termo || "a sua localização")}...</p>
  `;
  estadoMapa.textContent = `A procurar o mapa de ${termo || "a sua localização"}...`;
  estadoMapa.classList.remove("d-none");
  linkMapa.classList.add("d-none");
  galeriaCidade.innerHTML = "";
  badgeGaleria.textContent = "A carregar...";
  containerGaleria.classList.add("d-none");
  semFotosMsg.classList.add("d-none");

  const parametros = coordenadas
    ? { lat: coordenadas.latitude, lon: coordenadas.longitude }
    : { q: termo };

  try {
    const dados = await obterJSON(urlOpenWeather("weather", parametros));
    if (pedido !== pedidoAtual) return;

    inputCidade.value = dados.name;
    apresentarTempo(dados);
    atualizarMapa(dados);
    carregarGaleria(dados.name, dados.sys.country, dados.weather[0], dados.coord);
    carregarPrevisao(dados.coord, pedido);
  } catch (erro) {
    if (pedido !== pedidoAtual) return;
    console.error("Erro ao carregar dados meteorológicos:", erro);
    const mensagem = erro.message.toLowerCase() === "city not found"
      ? "Não encontrámos essa cidade. Verifique o nome e tente novamente."
      : `Não foi possível obter os dados meteorológicos: ${erro.message}`;
    mostrarErro(mensagem);
    estadoMapa.textContent = "Não foi possível localizar esta cidade no mapa.";
    mostrarSemImagens("As fotografias da cidade ficam disponíveis depois de carregar o tempo.");
    estadoPrevisao.textContent = "A previsão não está disponível.";
    terminarPesquisa(pedido);
  } finally {
    if (pedido === pedidoAtual) btnPesquisar.disabled = false;
  }
}

function apresentarTempo(dados) {
  const clima = dados.weather[0];
  const ventoKmh = Math.round(dados.wind.speed * 3.6);
  const cidade = escaparHTML(dados.name);
  const pais = escaparHTML(dados.sys.country);
  const descricao = escaparHTML(clima.description);
  const icone = `https://openweathermap.org/img/wn/${encodeURIComponent(clima.icon)}@4x.png`;

  conteudoTempo.innerHTML = `
    <div class="weather-layout">
      <div class="weather-primary text-center text-md-start">
        <span class="badge bg-info bg-opacity-10 text-info border border-info border-opacity-25 mb-2">
          <i class="bi bi-geo-alt-fill me-1"></i><span data-city="${cidade}">${cidade}, ${pais}</span>
        </span>
        <div class="d-flex align-items-center justify-content-center justify-content-md-start gap-2 weather-reading">
          <img class="icone-tempo" src="${icone}" alt="${descricao}">
          <div>
            <div class="temp-valor">${Math.round(dados.main.temp)}°C</div>
            <div class="text-capitalize weather-description">${descricao}</div>
          </div>
        </div>
      </div>

      <div class="weather-stats">
          <div class="stat-box text-center">
            <div class="small text-secondary"><i class="bi bi-thermometer-sun text-warning me-1"></i>Sensação térmica</div>
            <div class="fw-bold fs-6">${Math.round(dados.main.feels_like)}°C</div>
          </div>
          <div class="stat-box text-center">
            <div class="small text-secondary"><i class="bi bi-droplet-fill text-info me-1"></i>Humidade</div>
            <div class="fw-bold fs-6">${dados.main.humidity}%</div>
          </div>
          <div class="stat-box text-center">
            <div class="small text-secondary"><i class="bi bi-wind text-light me-1"></i>Vento</div>
            <div class="fw-bold fs-6">${ventoKmh} km/h</div>
          </div>
          <div class="stat-box text-center">
            <div class="small text-secondary"><i class="bi bi-clouds-fill text-secondary me-1"></i>Nuvens</div>
            <div class="fw-bold fs-6">${dados.clouds.all}%</div>
          </div>
      </div>
    </div>
  `;
}

function normalizarTexto(texto) {
  return String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function nomesAlternativosCidade(nomeCidade) {
  const aliases = {
    lisboa: ["lisboa", "lisbon"],
    lisbon: ["lisbon", "lisboa"],
    oporto: ["oporto", "porto"],
    porto: ["porto", "oporto"],
    londres: ["londres", "london"],
    london: ["london", "londres"],
    roma: ["roma", "rome"],
    rome: ["rome", "roma"],
    sevilha: ["sevilha", "seville"],
    seville: ["seville", "sevilha"],
    munique: ["munique", "munich"],
    munich: ["munich", "munique"],
    nova_york: ["new york", "new york city"],
    "new york": ["new york", "new york city"]
  };
  const nomeNormalizado = normalizarTexto(nomeCidade);
  const vistos = new Set();
  return [nomeCidade, ...(aliases[nomeNormalizado] || [])].filter((nome) => {
    const chave = normalizarTexto(nome);
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

function textoContemCidade(texto, nomesCidade) {
  const normalizado = normalizarTexto(texto);
  return nomesCidade.some((nome) => {
    const nomeNormalizado = normalizarTexto(nome).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${nomeNormalizado}($|[^a-z0-9])`).test(normalizado);
  });
}

function distanciaKm(lat1, lon1, lat2, lon2) {
  const radianos = (graus) => graus * Math.PI / 180;
  const diferencaLat = radianos(lat2 - lat1);
  const diferencaLon = radianos(lon2 - lon1);
  const a = Math.sin(diferencaLat / 2) ** 2
    + Math.cos(radianos(lat1)) * Math.cos(radianos(lat2)) * Math.sin(diferencaLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function imagemDaCidade(pagina, nomesCidade, coordenadas) {
  const info = pagina.imageinfo?.[0];
  if (info?.mime !== "image/jpeg" && info?.mime !== "image/png") return false;

  const metadados = info.extmetadata || {};
  const titulo = pagina.title?.replace(/^File:/i, "") || "";
  const textoTitulo = normalizarTexto(titulo);
  if (/\b(untitled|collage|montage|set of images|painting|artwork|illustration|poster|logo|flag|map|coat of arms|book|stamp|drawing)\b/i.test(textoTitulo)) {
    return false;
  }
  const outrasCidades = [
    "porto covo",
    "porto santo",
    "porto alegre",
    "porto moniz",
    "porto seguro",
    "porto velho",
    "porto novo",
    "matosinhos",
    "perafita"
  ];
  if (nomesCidade.some((nome) => ["porto", "oporto"].includes(normalizarTexto(nome)))
    && outrasCidades.some((outraCidade) => textoTitulo.includes(outraCidade))) return false;
  if (textoContemCidade(titulo, nomesCidade)) return true;

  const latitude = Number(metadados.GPSLatitude?.value);
  const longitude = Number(metadados.GPSLongitude?.value);
  return Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && distanciaKm(coordenadas.lat, coordenadas.lon, latitude, longitude) <= 15;
}

function pontuacaoMeteorologica(foto, clima) {
  const termosPorTempo = {
    Clear: ["sunny", "sunlight", "sunrise", "sunset", "blue sky", "clear sky"],
    Clouds: ["cloud", "overcast", "grey sky", "gray sky"],
    Rain: ["rain", "rainy", "wet", "storm"],
    Drizzle: ["drizzle", "rain", "wet"],
    Thunderstorm: ["thunder", "storm", "lightning"],
    Snow: ["snow", "snowy", "winter", "frost"],
    Mist: ["mist", "fog", "haze"]
  };
  const texto = normalizarTexto(`${foto.titulo} ${foto.descricao}`);
  return (termosPorTempo[clima.main] || []).some((termo) => texto.includes(termo)) ? 1 : 0;
}

function cidadeAtiva(nomeCidade) {
  const nomeExibido = conteudoTempo.querySelector("[data-city]")?.dataset.city;
  return nomeExibido && normalizarTexto(nomeExibido) === normalizarTexto(nomeCidade);
}

async function pesquisarFotosWikimedia(termo) {
  const parametros = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: termo,
    gsrnamespace: "6",
    gsrlimit: "30",
    prop: "imageinfo",
    iiprop: "url|mime|extmetadata",
    iiurlwidth: "1200",
    format: "json",
    origin: "*"
  });
  const dados = await obterJSON(`https://commons.wikimedia.org/w/api.php?${parametros}`);
  return Object.values(dados.query?.pages || {});
}

async function carregarGaleria(nomeCidade, codigoPais, clima, coordenadas) {
  const nomePais = new Intl.DisplayNames(["pt-PT"], { type: "region" }).of(codigoPais) || codigoPais;
  const nomesCidade = nomesAlternativosCidade(nomeCidade);
  const pesquisas = [
    ...nomesCidade.map((nome) => `${nome} ${nomePais} landmarks`),
    ...nomesCidade.map((nome) => `${nome} ${nomePais} city`),
    ...nomesCidade.map((nome) => `${nome} ${nomePais} city view`),
    ...nomesCidade.map((nome) => `${nome} ${nomePais} photo`),
    ...nomesCidade.map((nome) => `${nome} ${nomePais} skyline`)
  ];
  const fotos = [];
  const titulosVistos = new Set();

  try {
    for (const termo of pesquisas) {
      const paginas = await pesquisarFotosWikimedia(termo);
      if (!cidadeAtiva(nomeCidade)) return;

      for (const pagina of paginas) {
        const info = pagina.imageinfo?.[0];
        const url = info?.thumburl;
        const titulo = pagina.title?.replace(/^File:/i, "") || nomeCidade;
        const chave = normalizarTexto(titulo)
          .replace(/\b(cropped|crop|resized|edited|edit)\b/g, "")
          .replace(/[^a-z0-9]/g, "");
        if (!url || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(url)
          || !imagemDaCidade(pagina, nomesCidade, coordenadas)
          || titulosVistos.has(chave)) continue;

        const paginaCommons = info.descriptionurl
          || `https://commons.wikimedia.org/wiki/${encodeURIComponent(pagina.title.replace(/ /g, "_"))}`;
        const foto = { url, titulo, paginaCommons };
        titulosVistos.add(chave);
        fotos.push({
          ...foto,
          pontuacao: pontuacaoMeteorologica(foto, clima)
            + (textoContemCidade(titulo, nomesCidade) ? 2 : 0)
        });
      }

      if (fotos.length >= 3) break;
    }

    fotos.sort((a, b) => b.pontuacao - a.pontuacao);
    mostrarImagens(fotos, nomeCidade, clima);
  } catch (erro) {
    if (!cidadeAtiva(nomeCidade)) return;
    console.error("Erro ao carregar fotografias da cidade:", erro);
    mostrarSemImagens(`Não foi possível carregar fotografias de ${nomeCidade}.`);
  }
}

function mostrarSemImagens(mensagem) {
  galeriaCidade.innerHTML = "";
  containerGaleria.classList.add("d-none");
  semFotosMsg.querySelector("span").textContent = mensagem;
  semFotosMsg.classList.remove("d-none");
  badgeGaleria.textContent = "Sem fotografias locais";
}

function mostrarImagens(fotos, nomeCidade, clima) {
  if (!cidadeAtiva(nomeCidade)) return;
  if (fotos.length < 3) {
    mostrarSemImagens(`Encontrámos ${fotos.length} fotografias verificadas de ${nomeCidade}. Não vamos preencher os lugares em falta com imagens de outras cidades.`);
    return;
  }

  let proximaFoto = 3;
  const imagens = fotos.slice(0, 3);
  galeriaCidade.innerHTML = imagens.map((foto) => `
    <article class="city-photo-card">
      <a class="city-photo-link" href="${escaparHTML(foto.paginaCommons)}" target="_blank" rel="noopener noreferrer">
        <img src="${escaparHTML(foto.url)}" alt="${escaparHTML(foto.titulo)}" loading="lazy" decoding="async">
        <span class="photo-open"><i class="bi bi-box-arrow-up-right"></i><span class="visually-hidden">Abrir fotografia</span></span>
      </a>
      <div class="photo-caption">
        <p class="mb-1">${escaparHTML(foto.titulo)}</p>
        <span><i class="bi bi-geo-alt me-1"></i>${escaparHTML(nomeCidade)} <span aria-hidden="true">·</span> Wikimedia Commons</span>
      </div>
    </article>
  `).join("");

  galeriaCidade.querySelectorAll("img").forEach((imagem) => {
    imagem.addEventListener("error", () => {
      const alternativa = fotos[proximaFoto];
      if (alternativa) {
        proximaFoto += 1;
        imagem.src = alternativa.url;
        imagem.alt = alternativa.titulo;
        imagem.closest(".city-photo-card").querySelector("a").href = alternativa.paginaCommons;
        imagem.closest(".city-photo-card").querySelector(".photo-caption p").textContent = alternativa.titulo;
        return;
      }
      imagem.closest(".city-photo-card").remove();
      if (!galeriaCidade.children.length) {
        mostrarSemImagens(`As fotografias verificadas de ${nomeCidade} não estão disponíveis neste momento.`);
      }
    });
  });

  badgeGaleria.textContent = `${nomeCidade} · ${clima.description}`;
  containerGaleria.classList.remove("d-none");
  semFotosMsg.classList.add("d-none");
}

async function carregarPrevisao(coordenadas, pedido) {
  try {
    const dados = await obterJSON(urlOpenWeather("forecast", {
      lat: coordenadas.lat,
      lon: coordenadas.lon
    }));
    if (pedido !== pedidoAtual) return;

    if (!dados.list?.length) throw new Error("Não há dados de previsão disponíveis.");

    const labels = dados.list.map((item) => {
      const data = new Date(item.dt * 1000);
      return data.toLocaleString("pt-PT", {
        weekday: "short",
        day: "2-digit",
        hour: "2-digit"
      });
    });
    const temperaturas = dados.list.map((item) => Math.round(item.main.temp));

    estadoPrevisao.classList.add("d-none");
    chartPrevisao = new Chart(canvasPrevisao.getContext("2d"), {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Temperatura prevista (°C)",
          data: temperaturas,
          borderColor: "#38bdf8",
          backgroundColor: "rgba(56, 189, 248, 0.15)",
          borderWidth: 3,
          pointBackgroundColor: "#38bdf8",
          pointRadius: 2,
          pointHoverRadius: 5,
          tension: 0.35,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { labels: { color: "#cbd5e1" } }
        },
        scales: {
          x: {
            ticks: { color: "#94a3b8", maxTicksLimit: 8 },
            grid: { color: "rgba(148, 163, 184, 0.1)" }
          },
          y: {
            ticks: {
              color: "#94a3b8",
              callback: (valor) => `${valor}°`
            },
            grid: { color: "rgba(148, 163, 184, 0.1)" }
          }
        }
      }
    });
    terminarPesquisa(pedido);
  } catch (erro) {
    if (pedido !== pedidoAtual) return;
    estadoPrevisao.textContent = `Não foi possível carregar a previsão: ${erro.message}`;
    console.error("Erro ao carregar previsão:", erro);
    terminarPesquisa(pedido);
  }
}

formPesquisa.addEventListener("submit", (evento) => {
  evento.preventDefault();
  pesquisaManual = true;
  buscarDadosCidade(inputCidade.value);
});

function iniciarComLocalizacao() {
  if (!navigator.geolocation) {
    buscarDadosCidade("Lisboa");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (posicao) => {
      if (!pesquisaManual) buscarDadosCidade("", posicao.coords);
    },
    () => {
      if (!pesquisaManual) buscarDadosCidade("Lisboa");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
}

if (window.location.protocol === "file:" && !OPENWEATHER_API_KEY) {
  btnPesquisar.disabled = true;
  mostrarErro("Configure a chave OpenWeather no ficheiro config.local.js para usar a aplicação.");
  estadoMapa.textContent = "O mapa requer uma chave OpenWeather configurada.";
  estadoPrevisao.textContent = "A previsão requer uma chave OpenWeather configurada.";
} else {
  iniciarComLocalizacao();
}
