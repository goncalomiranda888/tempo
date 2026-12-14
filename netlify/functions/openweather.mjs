const endpointsPermitidos = new Set(["weather", "forecast"]);

function respostaJSON(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

export default async function handler(request) {
  if (request.method !== "GET") {
    return respostaJSON({ message: "Método não permitido." }, 405);
  }

  const parametrosEntrada = new URL(request.url).searchParams;
  const endpoint = parametrosEntrada.get("endpoint");
  if (!endpointsPermitidos.has(endpoint)) {
    return respostaJSON({ message: "Endpoint meteorológico inválido." }, 400);
  }

  const chave = process.env.OPENWEATHER_API_KEY;
  if (!chave) {
    console.error("A variável OPENWEATHER_API_KEY não está configurada.");
    return respostaJSON({ message: "A chave OpenWeather não está configurada no servidor." }, 500);
  }

  const parametrosAPI = new URLSearchParams({
    units: "metric",
    lang: "pt",
    appid: chave
  });
  const cidade = parametrosEntrada.get("q")?.trim();

  if (cidade) {
    if (cidade.length > 120) {
      return respostaJSON({ message: "O nome da cidade é demasiado longo." }, 400);
    }
    parametrosAPI.set("q", cidade);
  } else {
    const latitudeEntrada = parametrosEntrada.get("lat");
    const longitudeEntrada = parametrosEntrada.get("lon");
    if (latitudeEntrada === null || longitudeEntrada === null
      || latitudeEntrada.trim() === "" || longitudeEntrada.trim() === "") {
      return respostaJSON({ message: "Indique uma cidade ou coordenadas válidas." }, 400);
    }
    const latitude = Number(latitudeEntrada);
    const longitude = Number(longitudeEntrada);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return respostaJSON({ message: "Indique uma cidade ou coordenadas válidas." }, 400);
    }
    parametrosAPI.set("lat", String(latitude));
    parametrosAPI.set("lon", String(longitude));
  }

  try {
    const resposta = await fetch(
      `https://api.openweathermap.org/data/2.5/${endpoint}?${parametrosAPI}`
    );
    const corpo = await resposta.text();
    return new Response(corpo, {
      status: resposta.status,
      headers: {
        "content-type": resposta.headers.get("content-type") || "application/json",
        "cache-control": "no-store"
      }
    });
  } catch (erro) {
    console.error("Falha na comunicação com a OpenWeather:", erro);
    return respostaJSON({ message: "Não foi possível contactar a OpenWeather." }, 502);
  }
}
