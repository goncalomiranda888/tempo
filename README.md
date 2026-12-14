# MeteoPro

Aplicação de meteorologia com OpenWeather, fotografias Wikimedia Commons e mapa OpenStreetMap.

## Configuração

1. Copie `config.example.js` para `config.local.js`.
2. Substitua o texto de exemplo pela sua chave OpenWeather.
3. Abra `index.html` no navegador.

`config.local.js` é ignorado pelo Git para evitar guardar a chave no repositório. No modo local (`file://`), o navegador chama diretamente a OpenWeather e a chave fica visível nas ferramentas de desenvolvimento. No Netlify, a aplicação usa a função proxy abaixo, mantendo a chave no servidor.

## Publicar no Netlify

1. Importe este repositório no Netlify.
2. Em **Site configuration → Environment variables**, adicione `OPENWEATHER_API_KEY` com a sua chave.
3. Publique o site. A função `netlify/functions/openweather.mjs` faz as chamadas à OpenWeather sem expor a chave no código enviado ao navegador.

Não adicione a chave a ficheiros versionados nem a envie para o GitHub.
