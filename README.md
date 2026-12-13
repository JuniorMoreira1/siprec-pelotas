<p align="center"><img src="web/public/marca/logo-siprec.png" alt="SIPREC" width="200"></p>

# SIPREC: Sistema Integrado de Prevenção e Resposta a Eventos Climáticos

**Pelotas/RS.** O SIPREC avisa a população e a Defesa Civil **antes** da água chegar. Para cada endereço, diz se a casa corre risco, o que fazer antes de faltar luz e para onde ir. Esse plano fica salvo no celular e funciona sem internet. Para a Defesa Civil, há uma **Sala de Situação** que mostra a situação do dia com dados reais e simula cenários de cheia. Ela calcula quantas casas serão atingidas, quais bairros priorizar, quais UBS e escolas evacuar e onde vão faltar vagas de abrigo.

Projeto da equipe **Tortinha de Limão** no HACKAPEL 2026, cujo tema foi "Pelotas Resiliente: tecnologia para prevenir ou mitigar os efeitos dos eventos climáticos". O código é 100% livre (licença MIT).

## O que o sistema entrega

| Para quem | O que recebe |
|---|---|
| **Morador** | O risco da casa hoje, calculado com a previsão real (Baixo, Atenção ou Crítico), e a simulação "se for como em 2024". Também recebe: o abrigo mais próximo com vaga, marcado como **confirmado pela Defesa Civil** ou como **possível abrigo** enquanto não houver confirmação, a UBS de referência, uma lista do que fazer antes de faltar luz e a **mala de emergência** da orientação oficial da Defesa Civil do RS. Pode ouvir o resultado em voz alta, abrir a rota, ligar para o 199, mandar o plano no WhatsApp e salvar o **passaporte offline**, que também pode ser impresso. |
| **Defesa Civil** | Na aba **Hoje**: a situação do dia (Normal, Em observação ou Alerta), o registro da régua do Canal São Gonçalo, a **confirmação dos abrigos que vão abrir**, o impacto previsto, os canais que podem transbordar destacados no mapa e um **boletim escrito por IA**, com prioridades e SMS. Na aba **Simular cenário**: nível do canal, chuva em mm e falha do dique. Exporta relatório impresso, planilha CSV e link do cenário. |

**Acessibilidade:** o botão **A+** aumenta a letra. O resultado pode ser ouvido em voz alta. O texto evita jargão técnico ("terreno muito baixo" no lugar de "cota 0 a 2 m"). A tela foi pensada primeiro para o celular.

## Por que antes do evento

Na cheia da Lagoa dos Patos, a água leva de **7 a 10 dias** para chegar a Pelotas, e a chuva forte dá de 1 a 3 dias de aviso para os arroios. Nesse tempo a população ainda tem energia e internet. O SIPREC usa essa janela para:

1. dizer **a quem a água vai chegar**, pela altura do terreno de cada um dos **165.896 domicílios** do Censo 2022;
2. dizer **o que fazer**, com uma lista adaptada ao que aconteceu no local em 2024 (avanço da lagoa, retorno de esgoto, banhado nos fundos);
3. dizer **para onde ir**: o abrigo em terreno seguro e com vaga e a UBS que assume o atendimento;
4. deixar tudo **salvo no aparelho**: o app funciona offline (PWA) e o passaporte pode ser impresso.

## Dados reais do dia

| Sinal | Fonte | Uso |
|---|---|---|
| Chuva prevista para 7 dias, dia a dia | **Open-Meteo** (modelos ECMWF, GFS e outros, gratuito e sem chave) | Risco dos arroios e da drenagem, cenário "Hoje" |
| Vazão prevista do **Rio Jacuí** (entrada da Lagoa dos Patos) e do **Arroio Pelotas** | **GloFAS/Copernicus**, via Open-Meteo Flood API | Aviso antecipado de 7 a 10 dias, comparado com os últimos 10 anos e com o pico de 2024 |
| Nível do **Canal São Gonçalo** | Leitura da régua registrada pela Defesa Civil na Sala de Situação (não há medição pública online) | Cheia do canal no cenário "Hoje" |

A **situação do dia** combina esses sinais com regras simples e ajustáveis (`api/hoje.py`). Ela passa a **Alerta** quando a chuva prevista pode fazer algum canal da cidade transbordar.

## Como funciona

```
Kit oficial do Hackapel (KML, SHP, XLSX, MDT 50 cm) + OpenStreetMap (arroios e canais)
        │  pipeline/preparar_dados.py  e  pipeline/arroios.py   (GeoPandas, Rasterio)
        ▼
dados/processado/  ──►  API FastAPI (api/)  ◄── Open-Meteo / GloFAS (dados do dia)
web/public/data/   ──►  Web React + Leaflet + OpenStreetMap (web/), PWA offline
                               │
                               └── IA (Groq, modelo aberto gpt-oss-120b): textos para morador e Defesa Civil
```

| Peça | O que faz |
|---|---|
| **Pipeline** (`pipeline/preparar_dados.py`) | Lê o kit, remove duplicados por `COD_UNICO_` e filtra `Domicílio particular`. Amostra a altura do terreno de cada domicílio no **MDT 50 cm (2015)** e cruza com as cotas do Decreto 7.072/2025 (dentro e fora do dique), as áreas alagadas em 2024 (classificando cada relato), o mapa de risco de 07/05/2024 e as microrregiões. Classifica UBS e escolas como seguras: terreno de 5 m ou mais, fora das faixas de risco e das áreas alagadas. |
| **Arroios** (`pipeline/arroios.py`) | Baixa do OpenStreetMap os arroios, sangas e canais de Pelotas e calcula, para cada casa, a altura acima do curso d'água mais próximo. |
| **Motor de risco** (`api/motor_risco.py`) | Regras auditáveis, **sem IA**. **Canal:** a casa é atingida se o terreno estiver abaixo do nível do canal, respeitando o dique (o cenário pode simular a falha dele). **Arroios:** acima de 60 mm de chuva em 3 dias, o arroio sobe cerca de 1 m a cada 100 mm e atinge as casas a até 150 m dele que estejam abaixo dessa subida. Classifica como Crítico, Atenção ou Baixo. **Precaução:** se a água chega ao terreno numa área que precisou ser evacuada em 2024 (mapa de risco de 07/05/2024), a casa vai direto para Crítico. |
| **Previsão por canal** (`api/main.py`) | Para o Canal do Pepino, o Canal Santa Bárbara, a Sanga da Barbuda, a Sanga Funda, o Arroio Pelotas e os demais arroios, calcula com quantos mm de chuva cada um começa a transbordar. Com a previsão do dia, marca cada um como "sem risco previsto", "atenção" ou "pode transbordar". |
| **Abrigos** | A Defesa Civil marca na Sala de Situação quais escolas seguras vão abrir, porque a escolha final depende de logística. Até a confirmação, cada morador vê o local seguro mais próximo como **possível abrigo**. Depois dela, vê o **abrigo confirmado** mais perto de casa com vaga. A distribuição usa um algoritmo guloso por distância com limite de capacidade (metade das vagas escolares) e mostra a ocupação, os abrigos lotados e quantas pessoas ficam sem vaga. |
| **IA** (`api/ia.py`) | Modelo aberto **gpt-oss-120b** (licença Apache 2.0) via **Groq** (plano gratuito). Escreve a explicação do risco para o morador em linguagem simples e o boletim da Defesa Civil (resumo, 3 prioridades para 48 h e SMS). **A IA nunca decide o nível, o abrigo ou a UBS:** recebe os números prontos do motor de regras. Uma checagem automática corrige termos técnicos e frases que tratem previsão como fato ("inundadas" vira "podem ser atingidas"). Sem IA disponível, entra um texto padrão e o sistema continua funcionando. |
| **Web** (`web/`) | Início com a situação de hoje, **Minha casa**, **Sala de Situação** e **Passaporte** com QR Code. É um PWA: instala no celular e funciona offline. |

### Validação com o evento de 2024

Dos 10.678 domicílios dentro das áreas alagadas em 2024, **73,5%** têm terreno abaixo de 3,13 m (o pico do canal) e **85,8%** abaixo de 4 m. O restante coincide com os relatos de retorno de esgoto e banhado, que o motor trata como risco local.

### Validação de uso

As telas foram revisadas em várias rodadas com quatro perfis de usuário: uma moradora jovem que usa tudo pelo celular, um morador idoso que só usa o WhatsApp, um técnico da Defesa Civil e uma coordenadora da Defesa Civil. As correções de cada rodada estão no histórico do Git.

## Rodar localmente

Requisitos: Python 3.12 e Node 22 ou mais recente.

```bash
python -m venv .venv && .venv/Scripts/activate      # Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cd web && npm ci && npm run build && cd ..
cp .env.example .env                                 # coloque sua chave gratuita do Groq (opcional)
cd api && uvicorn main:app --port 8000               # http://localhost:8000
```

Para desenvolvimento do frontend: `cd web && npm run dev`. O proxy envia `/api` para a porta 8000.

### IA

- **Groq (padrão):** crie uma chave gratuita em console.groq.com e coloque em `.env` como `GROQ_API_KEY=`. **Nunca envie o `.env` para o Git.**
- **Sem nuvem (opcional):** com o [Ollama](https://ollama.com), use `ollama pull llama3.2:3b` e `OLLAMA_URL=http://localhost:11434` no `.env`. O modelo é menor, então é mais lento e escreve pior.
- **Sem nenhum dos dois:** o sistema usa textos padrão.

### Docker (implantação)

```bash
docker compose up -d --build                         # lê a chave do Groq do arquivo .env
```

### Regenerar os dados a partir do kit

```bash
pip install -r requirements-pipeline.txt
python pipeline/preparar_dados.py --kit "/caminho/do/kit"
python pipeline/arroios.py --kit "/caminho/do/kit"
```

O kit precisa das pastas `Dados KML`, `Dados SHP`, `Dados planilhas`, `MDT - Modelo Digital de Terreno` e `Dados MyMaps/dados_enchente_2024_mymaps.kml`. Este último é o export KML do mapa "Dados Enchente 2024" do Observatório.

## API

| Rota | Descrição |
|---|---|
| `GET /api/hoje` | Situação do dia: chuva, vazão do Jacuí e do Arroio Pelotas, régua do canal, previsão por canal e nível de vigilância |
| `GET /api/abrigos` | Escolas seguras que podem servir de abrigo e quais já foram confirmadas |
| `POST /api/abrigos/confirmados` | A Defesa Civil confirma os abrigos que vão abrir; lista vazia volta a "possível abrigo" (em produção, protegido por `DEFESA_CIVIL_TOKEN`) |
| `POST /api/hoje/nivel` | Registra a leitura da régua do Canal São Gonçalo (em produção, protegido por `DEFESA_CIVIL_TOKEN`) |
| `GET /api/busca?q=` | Busca de endereço no cadastro do Censo 2022 |
| `GET /api/ponto?lat=&lon=` | Domicílio mais próximo de um ponto |
| `POST /api/diagnostico` | `{cod_unico \| lat,lon, nivel_m, dique_falha, chuva_mm}` → nível, motivos, abrigo, UBS e explicação da IA |
| `GET /api/situacao?nivel_m=&dique_falha=&chuva_mm=` | Painel da Sala de Situação para um cenário |
| `GET /api/boletim?nivel_m=&dique_falha=&chuva_mm=&hoje=` | Boletim da IA (resumo, prioridades e SMS) |
| `GET /api/clima` | Previsão Open-Meteo para 7 dias |
| `GET /api/ia`, `/api/saude` | Provedor de IA ativo e estado do servidor |
| `GET /api/equipamentos`, `/api/resumo` | Equipamentos classificados e resumo dos dados |

## Implantação na Prefeitura

- **Hospedagem:** um container (`Dockerfile`) na COINPEL. Não há dados pessoais, só endereços públicos do CNEFE, o que simplifica a adequação à LGPD.
- **Rotina da Defesa Civil:** registrar a leitura da régua do Canal São Gonçalo e, no alerta, confirmar os abrigos que vão abrir. O sistema recalcula o risco e o abrigo de cada família.
- **Distribuição:** o link do plano pode seguir nos canais de alerta que já existem (Cell Broadcast, SMS e WhatsApp da Defesa Civil), segmentado por bairro.
- **Validação necessária pela Defesa Civil:** lista oficial de abrigos e capacidades, textos dos alertas e calibração dos parâmetros de chuva e arroios com as ocorrências reais.
- **Atualização:** basta rodar o pipeline de novo quando houver novo mapa, decreto ou levantamento.
- **Evolução:** histórico das leituras da régua, sensores automáticos de nível, previsão do Digital Twin Lagoa dos Patos (FURG/UFPel), rota que desvia de vias alagadas e outros eventos no motor de risco (vendaval, tornado).

## Limitações conhecidas

- **Modelos simples:** o modelo do canal ("banheira") não simula vento, tempo de propagação nem drenagem. O modelo dos arroios é uma **calibração inicial** (chuva → subida). Os dois estimam a exposição; não são previsões hidrológicas.
- **Régua manual:** não há medição pública online do Canal São Gonçalo, então o nível do dia depende do registro da Defesa Civil.
- **Previsão muda:** a chuva prevista é atualizada ao longo do dia, e os números da tela mudam junto.
- **Dados de base:** o MDT é de 2015, e a coordenada do IBGE pode ser aproximada (campo `NV_GEO_COO` de 3 a 6, sinalizado no diagnóstico).
- **Abrigos:** as capacidades são estimadas a partir das vagas escolares, e as escolas indicadas precisam de validação oficial.
- **Premissas ajustáveis em `motor_risco.py`:** 2,6 moradores por domicílio e 34% indo para abrigo público (proporção observada em maio de 2024).

## Fontes de dados

**IBGE:** CNEFE do Censo 2022.
**Prefeitura de Pelotas:** MDT 50 cm (2015), Observatório (áreas alagadas em 2024 e mapa de risco de 07/05/2024), Decreto 7.072/2025, UBS, escolas e hospitais.
**Defesa Civil do RS:** folder "Inundação" (mala de emergência, orientações e alertas por SMS 40199), em defesacivil.rs.gov.br/material-para-impressao.
**Open-Meteo:** previsão do tempo.
**GloFAS/Copernicus:** vazão dos rios.
**OpenStreetMap:** mapa base, arroios e canais. © colaboradores do OpenStreetMap, licença ODbL.
