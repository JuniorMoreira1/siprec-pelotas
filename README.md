# Escudo Pelotas

**Preparação antecipada para cheias em Pelotas/RS.** Diagnóstico de risco por endereço, abrigo seguro com capacidade, UBS de referência e um **Passaporte Offline** que continua no celular quando faltam luz e internet. Inclui uma **Sala de Situação** para a Defesa Civil simular cenários e ver, antes da água chegar, quantos domicílios serão atingidos, quais equipamentos evacuar e onde faltarão vagas de abrigo.

Projeto da equipe **Tortinha de Limão** no HACKAPEL 2026, cujo tema foi "Pelotas Resiliente: tecnologia para prevenir ou mitigar os efeitos dos eventos climáticos". Código 100% livre (licença MIT).

## Por que antes do evento

Na Lagoa dos Patos, a cheia leva de **7 a 10 dias** para chegar a Pelotas. É a janela em que a população ainda tem energia e internet. O Escudo usa esse tempo para:

1. dizer **a quem** a água vai chegar, com base na cota do terreno de cada um dos 165.896 domicílios do Censo 2022;
2. dizer **o que fazer**, com um checklist adaptado ao histórico do local (avanço da lagoa, retorno de esgoto, banhado nos fundos);
3. dizer **para onde ir**, com o abrigo em terreno seguro e com vaga e a UBS que assume o atendimento;
4. deixar tudo **salvo no aparelho**: o app funciona offline e o passaporte pode ser impresso.

## Como funciona

```
Kit oficial (KML, SHP, XLSX, MDT 50 cm)
        │  pipeline/preparar_dados.py  (GeoPandas, Rasterio)
        ▼
dados/processado/  ─────────────►  API FastAPI (api/)
web/public/data/   ─────────────►  Web React + Leaflet + OSM (web/), PWA offline
```

| Peça | O que faz |
|---|---|
| **Pipeline** | Lê o kit, remove duplicados por `COD_UNICO_`, filtra `Domicílio particular`, amostra a cota de cada domicílio no **MDT 50 cm (2015)** e cruza com cotas do Decreto 7.072/2025 (dentro e fora do dique), áreas alagadas em 2024 (classificando o relato), mapa de risco de 07/05/2024 e microrregiões. Também classifica UBS e escolas como seguras (terreno ≥ 5 m, fora das faixas e das áreas alagadas). |
| **Motor de risco** (`api/motor_risco.py`) | Regras auditáveis, **sem IA**. Modelo "banheira": a casa é atingida se a cota do terreno estiver abaixo do nível do canal, respeitando o dique, e o cenário pode considerar a falha do dique. Classifica como Crítico, Atenção ou Baixo. |
| **Alocação de abrigos** | Algoritmo guloso por distância com limite de capacidade (metade das vagas escolares). Mostra a superlotação e quantas pessoas ficam sem vaga. |
| **IA** (`api/ia.py`) | Modelo **aberto Llama** via **Ollama (local)** ou Groq. Escreve o diagnóstico em linguagem simples, o checklist adaptado e a mensagem curta para SMS ou WhatsApp. **A IA nunca decide o nível, o abrigo ou a UBS.** Sem IA disponível, entra o texto padrão. |
| **Clima** | Open-Meteo (gratuito, sem chave): chuva e vento sul em 7 dias, como sinal de atenção. |
| **Web** | Visão Morador (busca, diagnóstico, checklist, passaporte), Sala de Situação (indicadores por cenário) e Passaporte Offline com QR Code. |

### Validação com o evento de 2024

Dos 10.678 domicílios dentro das áreas alagadas em 2024, **73,5%** têm terreno abaixo de 3,13 m (o pico do canal) e **85,8%** abaixo de 4 m. O restante coincide com os relatos de retorno de esgoto e banhado, que o motor trata como risco local.

## Rodar localmente

Requisitos: Python 3.12 e Node 22 ou mais recente.

```bash
python -m venv .venv && .venv/Scripts/activate      # Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cd web && npm ci && npm run build && cd ..
cp .env.example .env                                 # configure a IA (opcional)
cd api && uvicorn main:app --port 8000               # http://localhost:8000
```

Para desenvolvimento do frontend: `cd web && npm run dev`. O proxy envia `/api` para a porta 8000.

### IA local (sem nuvem)

```bash
ollama pull llama3.2:3b       # em .env: OLLAMA_URL=http://localhost:11434
```

### Docker (implantação)

```bash
docker compose up -d --build                         # sobe a API, a web e o Ollama
docker compose exec ollama ollama pull llama3.2:3b
```

### Regenerar os dados a partir do kit

```bash
pip install -r requirements-pipeline.txt
python pipeline/preparar_dados.py --kit "/caminho/do/kit"
```

O kit precisa das pastas `Dados KML`, `Dados SHP`, `Dados planilhas`, `MDT - Modelo Digital de Terreno` e `Dados MyMaps/dados_enchente_2024_mymaps.kml`. Este último é o export KML do mapa "Dados Enchente 2024" do Observatório.

## API

| Rota | Descrição |
|---|---|
| `GET /api/busca?q=` | Busca de endereço no cadastro do Censo 2022 |
| `GET /api/ponto?lat=&lon=` | Domicílio mais próximo de um ponto |
| `POST /api/diagnostico` | `{cod_unico \| lat,lon, nivel_m, dique_falha}` → nível, motivos, abrigo, UBS, orientação da IA |
| `GET /api/situacao?nivel_m=&dique_falha=` | Painel da Sala de Situação |
| `GET /api/clima` | Previsão Open-Meteo para 7 dias |
| `GET /api/equipamentos`, `/api/resumo` | Equipamentos classificados e resumo dos dados |

## Implantação na Prefeitura

- **Hospedagem:** um container (`Dockerfile`) na COINPEL. Não há dados pessoais, só endereços públicos do CNEFE, então a LGPD fica simplificada.
- **Distribuição:** o link do passaporte pode seguir nos alertas que já existem (SMS 40199, Cell Broadcast e o WhatsApp da Defesa Civil), segmentado por microrregião.
- **Validação necessária pela Defesa Civil:** lista oficial de abrigos e capacidades, textos dos alertas e calibração do modelo com a régua do Canal São Gonçalo.
- **Atualização:** basta rodar o pipeline de novo quando houver novo mapa, decreto ou levantamento.
- **Evolução:** integrar a previsão do Digital Twin Lagoa dos Patos (FURG/UFPel), traçar rota que evita vias alagadas, incluir outros eventos (vendaval, tornado) no motor de risco e registrar ocorrências pelo próprio app.

## Limitações conhecidas

- O modelo "banheira" não simula vento, chuva local, drenagem nem tempo de propagação. É uma estimativa de exposição, não uma previsão hidrológica.
- O MDT é de 2015, e a coordenada do IBGE pode ser aproximada (campo `NV_GEO_COO` de 3 a 6, sinalizado no diagnóstico).
- As capacidades de abrigo são estimadas a partir das vagas escolares, e as escolas indicadas precisam de validação oficial.
- 2,6 moradores por domicílio e 34% indo para abrigo público (proporção observada em maio de 2024) são premissas ajustáveis em `motor_risco.py`.

## Fontes de dados

IBGE: CNEFE do Censo 2022 · Prefeitura de Pelotas: MDT 50 cm (2015), Observatório (áreas alagadas 2024, mapa de risco de 07/05/2024), Decreto 7.072/2025, UBS, escolas e hospitais · Open-Meteo · OpenStreetMap.
