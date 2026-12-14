# MeteoPro

Aplicação de meteorologia com OpenWeather, fotografias Wikimedia Commons e mapa OpenStreetMap.

## Configuração

1. Copie `config.example.js` para `config.local.js`.
2. Substitua o texto de exemplo pela sua chave OpenWeather.
3. Abra `index.html` no navegador.

`config.local.js` é ignorado pelo Git para evitar guardar a chave no repositório. Como a aplicação chama a API diretamente no navegador, a chave continua visível a quem utilizar a aplicação. Para uma publicação pública, use um backend como proxy e proteja/restrinja a chave.
