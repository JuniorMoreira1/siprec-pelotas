# SIPREC: objetivos

**SIPREC · Sistema Integrado de Prevenção e Resposta a Eventos Climáticos** · Pelotas/RS · Equipe Tortinha de Limão · HACKAPEL 2026

## Objetivo geral
Antecipar a resposta às cheias e aos alagamentos em Pelotas, usando a previsão real do dia e a janela de 7 a 10 dias entre a subida da Lagoa dos Patos e a chegada da água à cidade, para que cada morador saiba o seu risco, o que fazer e para onde ir, e para que a Defesa Civil dimensione casas atingidas, locais a evacuar e vagas de abrigo antes do evento.

## Objetivos específicos
1. **Mostrar a situação de hoje** com dados reais e gratuitos: chuva prevista (Open-Meteo), vazão prevista do Rio Jacuí e do Arroio Pelotas (GloFAS/Copernicus) e a leitura da régua do Canal São Gonçalo registrada pela Defesa Civil, classificando o dia em Normal, Em observação ou Alerta.
2. **Estimar o risco de cada um dos 165.896 domicílios** do Censo 2022, cruzando a altura do terreno (MDT 50 cm), a proteção do dique, o histórico de maio/2024 e duas fontes de água: a cheia do Canal São Gonçalo e o transbordo dos arroios e canais da cidade (Pepino, Santa Bárbara e outros) com a chuva prevista. Por precaução, quem está na área de evacuação imediata de 2024 e recebe água no terreno vai direto para risco crítico.
3. **Gerar com inteligência artificial** (modelo aberto gpt-oss-120b, via Groq) a explicação do risco em linguagem simples para o morador e o boletim da Defesa Civil (resumo, 3 prioridades e SMS), mantendo nível de alerta, abrigo e checklist em regras técnicas auditáveis e checando o texto da IA antes de exibir.
4. **Indicar a cada família um abrigo seguro e uma UBS**, distribuindo a demanda pela capacidade das escolas. A Defesa Civil confirma quais abrigos vão abrir; até lá, o morador vê "possível abrigo", e depois o abrigo confirmado mais próximo.
5. **Entregar um plano de emergência no celular** (PWA e versão impressa com QR Code), com a mala de emergência oficial da Defesa Civil do RS, que continua acessível sem luz e sem internet.
6. **Oferecer à Defesa Civil uma Sala de Situação** com a rotina do dia (régua, impacto previsto, boletim, confirmação de abrigos com aviso de falta de vagas) e um simulador de cenários (chuva, nível do canal, falha no dique), com relatório para imprimir e planilha.
7. **Ser acessível a quem tem pouca familiaridade com tecnologia**: letra ajustável (A+), leitura em voz alta, texto sem jargão, botões para ligar 199, mandar no WhatsApp e ver o caminho a pé.
