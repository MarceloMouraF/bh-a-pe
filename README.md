# BH a pé e de bike

Rotas para andar, correr e pedalar em Belo Horizonte (MG), com a inclinação das ruas, as ciclovias e
os botecos, prédios históricos, museus e praças do caminho. Também monta roteiro de carro por raio e
exporta a rota em GPX e os lugares escolhidos para o Google My Maps.

**Site:** https://marcelomouraf.github.io/bh-a-pe/

Projeto independente, sem vínculo com a prefeitura nem com os bares.

## Fontes

- **Ruas, limites, parte dos lugares e mapa de fundo:** © colaboradores do
  [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), pelo
  [OpenFreeMap](https://openfreemap.org).
- **Altitude:** curvas de nível de 1 m de 2015, da Prefeitura de Belo Horizonte. Fora da cidade,
  Copernicus WorldDEM-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido
  pela União Europeia e pela ESA.
- **Ciclovias, cadastro de empresas, praças e bens tombados:**
  [Dados Abertos da Prefeitura de Belo Horizonte](https://dados.pbh.gov.br/) (Creative Commons
  Atribuição), com adaptações. Bens tombados também do Wikidata.
- **Bares com Alma:** [Portal Belo Horizonte](https://portalbelohorizonte.com.br/barescomalma).

Os dados são de dezembro de 2026. A página Sobre do site explica as contas e os limites.

## Como funciona

HTML, CSS e JavaScript, sem servidor nem etapa de montagem. O mapa usa o
[MapLibre GL JS](https://maplibre.org/), e as rotas são calculadas no próprio navegador. Para ver no
computador, abra o `index.html`.
