import { SupportedLanguage } from './appTranslations';

/**
 * Textos da landing page (/lp), no ritmo de página de produto: pouco texto, uma ideia por
 * seção. Português, italiano e inglês; outros idiomas caem no inglês.
 * Sem depoimentos, nomes ou números de usuários inventados: a seção de depoimentos só aparece
 * quando TESTIMONIALS tiver depoimentos reais (com autorização de quem escreveu).
 */

export type LandingLanguage = 'pt' | 'it' | 'en';

export interface LandingTestimonial {
  name: string;
  detail: string; // ex.: "Ponteiro · 19 anos"
  text: string;
  resultCm?: number; // ganho medido no app, se houver
}

/** Depoimentos reais (vazio = seção escondida). Um array por idioma. */
export const TESTIMONIALS: Record<LandingLanguage, LandingTestimonial[]> = {
  pt: [],
  it: [],
  en: [],
};

export interface LandingCopy {
  nav: { login: string; plans: string; how: string };
  hero: {
    titleA: string; // linha antes do destaque
    highlight: string; // palavra destacada
    titleB: string; // linha depois do destaque
    subtitle: string;
    cta: string;
    secondary: string;
    micro: string;
  };
  phone: {
    greeting: string;
    session: string;
    setLabel: string; // "Série {{n}} de 4"
    jumpLabel: string;
    zone: string;
    inZone: string;
    above: string;
    below: string;
    nextLoad: string;
    cmj: string;
    readiness: string;
    ready: string;
    takeoff: string;
    landing: string;
    flight: string;
    calculating: string;
    slowmo: string;
  };
  features: {
    kicker: string;
    title: string;
    items: Array<{ title: string; text: string; tag: string; metric: string }>;
  };
  discovery: {
    kicker: string;
    title: string;
    text: string;
    statLabel: string;
    curveBadge: string;
    heavyLabel: string;
    lightLabel: string;
    peakLabel: string;
    problems: string[];
  };
  science: {
    heroPill: string;
    kicker: string;
    title: string;
    text: string;
    statNumber: string;
    statCaption: string;
    stats: Array<{ value: string; label: string; accent?: 'red' | 'cyan' }>;
    cta: string;
    pillars: Array<{ id: string; label: string; count: number }>;
  };
  how: { title: string; steps: Array<{ title: string; text: string }> };
  showcase: { title: string; items: Array<{ title: string; text: string }> };
  testimonials: { title: string; gain: string };
  pricing: {
    title: string;
    subtitle: string;
    popular: string;
    plan1: string;
    plan3: string;
    plan6: string;
    save3: string;
    save6: string;
    perDay: string;
    perMonth: string;
    billed1: string;
    billed3: string;
    billed6: string;
    cta: string;
    renews: string;
    secure: string;
  };
  guarantee: { title: string; text: string };
  faq: { title: string; items: Array<{ q: string; a: string }> };
  final: { title: string; subtitle: string; cta: string };
  footer: {
    tagline: string;
    product: string;
    legal: string;
    terms: string;
    privacy: string;
    refund: string;
    rights: string;
  };
  stickyCta: string;
}

const pt: LandingCopy = {
  nav: { login: 'Entrar', plans: 'Planos', how: 'Como funciona' },
  hero: {
    titleA: 'Salte',
    highlight: 'mais alto',
    titleB: 'com a carga certa',
    subtitle: 'O app mede cada salto pela câmera do celular e ajusta a carga a cada série, para você treinar sempre na zona de potência máxima.',
    cta: 'Ver planos',
    secondary: 'Como funciona',
    micro: 'Planos mensal, trimestral ou semestral • Cancele quando quiser • Garantia de 7 dias',
  },
  phone: {
    greeting: 'Bom treino,',
    session: 'Salto com carga',
    setLabel: 'Série {{n}} de 4',
    jumpLabel: 'altura do salto',
    zone: 'zona ótima 18,5–21,5 cm',
    inZone: 'Na zona ótima',
    above: 'Acima da zona',
    below: 'Abaixo da zona',
    nextLoad: 'Próxima série',
    cmj: 'CMJ',
    readiness: 'Check-in',
    ready: 'Pronto',
    takeoff: 'DECOLAGEM',
    landing: 'POUSO',
    flight: 'TEMPO DE VOO',
    calculating: 'Calculando a altura…',
    slowmo: 'CÂMERA LENTA',
  },
  features: {
    kicker: 'TECNOLOGIA VERTICAM',
    title: 'Tudo para o seu salto subir.',
    items: [
      {
        title: 'Medição pela câmera',
        text: 'Filme em câmera lenta. A IA calcula a altura de cada salto em centímetros.',
        tag: '240 FPS · IA',
        metric: 't = 0,41s  →  20,6 cm',
      },
      {
        title: 'Carga ótima automática',
        text: 'O app encontra o peso com que você salta na zona de potência máxima.',
        tag: 'ZONA OPL',
        metric: 'ALVO 18,5–21,5 cm',
      },
      {
        title: 'Ajuste a cada série',
        text: 'Saltou fora da zona? A próxima série já vem com a carga corrigida.',
        tag: 'TEMPO REAL',
        metric: '23,4 cm  →  +2 kg  →  20,2 cm ✓',
      },
      {
        title: 'Cuidado com o tendão',
        text: 'Volume controlado e checagem de dor no joelho antes de treinar.',
        tag: 'SNC & JOELHO',
        metric: 'CORTE DE FADIGA · 10%',
      },
    ],
  },
  discovery: {
    kicker: 'A DESCOBERTA',
    title: 'Existe uma carga que gera a potência máxima.',
    text: 'A ciência do esporte mostra que o salto com carga rende mais quando você salta cerca de 20 cm com o peso. Ela muda todo dia com o seu cansaço, por isso o VertiCam mede cada salto.',
    statLabel: 'altura ideal com carga na zona ótima',
    curveBadge: 'CURVA DE POTÊNCIA · OPL',
    heavyLabel: 'PESADO · LENTO',
    lightLabel: 'LEVE · SEM CARGA',
    peakLabel: 'PICO DE POTÊNCIA',
    problems: ['Ficha igual para todo mundo', 'Carga escolhida no chute', 'Salto que ninguém mede'],
  },
  science: {
    heroPill: 'BASEADO EM 380 ESTUDOS CIENTÍFICOS (PUBMED)',
    kicker: 'CIÊNCIA AUDITÁVEL · PUBMED',
    title: '380 estudos científicos transformados em 1 algoritmo.',
    text: 'O algoritmo do VertiCam foi construído sobre 380 estudos científicos de biomecânica e potência de salto. Se você estudasse 1 por semana, levaria mais de 7 anos — e ainda precisaria de um laboratório de R$ 40 mil pra aplicar. Nós colocamos os 380 dentro da câmera do seu celular.',
    statNumber: '380',
    statCaption: 'estudos revisados por pares catalogados com PMID e DOI',
    stats: [
      { value: '380', label: 'estudos revisados por pares no PubMed', accent: 'red' },
      { value: '+7 anos', label: 'se você estudasse 1 artigo por semana' },
      { value: 'R$ 40 mil', label: 'de laboratório dentro da sua câmera', accent: 'cyan' },
    ],
    cta: 'Explorar os 380 estudos no PubMed',
    pillars: [
      { id: 'opl_power_load', label: 'Carga Ótima OPL', count: 50 },
      { id: 'vbt_velocity_loss', label: 'VBT & Corte 10%', count: 65 },
      { id: 'cmj_cns_readiness', label: 'SNC & CMJ', count: 65 },
      { id: 'fv_profile_eur', label: 'Força-Velocidade & EUR', count: 60 },
      { id: 'camera_flight_time', label: 'Câmera & Tempo de Voo', count: 40 },
      { id: 'patellar_tendon_isometrics', label: 'Tendão Patelar', count: 50 },
      { id: 'volleyball_plyometrics', label: 'Vôlei & Pliometria', count: 50 },
    ],
  },
  how: {
    title: 'Três passos, só com o celular.',
    steps: [
      { title: 'Meça', text: 'Avalie seu salto pela câmera.' },
      { title: 'Treine', text: 'Siga o plano com a carga ideal.' },
      { title: 'Evolua', text: 'Reavaliação todo mês, em centímetros.' },
    ],
  },
  showcase: {
    title: 'Por dentro do app.',
    items: [
      { title: 'Medição', text: 'Altura e tempo de voo, quadro a quadro.' },
      { title: 'Painel', text: 'Evolução e rotina da semana.' },
      { title: 'Avaliações', text: 'CMJ, SJ e reavaliação mensal.' },
      { title: 'Ativação', text: 'Aquecimento guiado antes das séries.' },
      { title: 'Equipamento', text: 'Barra, halteres ou mochila em casa.' },
    ],
  },
  testimonials: { title: 'Quem já treina com o VertiCam.', gain: '+{{cm}} cm medidos no app' },
  pricing: {
    title: 'Escolha seu plano.',
    subtitle: 'Acesso completo em todos os planos.',
    popular: 'MAIS ESCOLHIDO',
    plan1: 'Mensal',
    plan3: 'Trimestral',
    plan6: 'Semestral',
    save3: 'ECONOMIZE 37%',
    save6: 'ECONOMIZE 50%',
    perDay: 'por dia',
    perMonth: '/mês',
    billed1: 'cobrado todo mês',
    billed3: 'cobrado a cada 3 meses',
    billed6: 'cobrado a cada 6 meses',
    cta: 'Começar agora',
    renews: 'Renovação automática. Cancele quando quiser, com um clique na sua conta.',
    secure: 'Pagamento seguro com criptografia SSL',
  },
  guarantee: {
    title: 'Garantia de 7 dias',
    text: 'Se não gostar, por qualquer motivo, devolvemos 100% do valor.',
  },
  faq: {
    title: 'Dúvidas que talvez você tenha.',
    items: [
      { q: 'Preciso de equipamento?', a: 'Do celular para filmar e de algum peso: barra, halteres ou até uma mochila com peso. O app indica a carga certa para o que você tem.' },
      { q: 'Funciona para iniciantes?', a: 'Sim. Todo atleta começa pela calibração do método, inclusive quem já treina há anos.' },
      { q: 'Como o celular mede o salto?', a: 'Você filma em câmera lenta com o corpo inteiro aparecendo. A IA encontra a decolagem e o pouso e calcula a altura pelo tempo de voo.' },
      { q: 'Preciso baixar algum aplicativo?', a: 'Não. Funciona no navegador do iPhone e do Android, e dá para adicionar à tela inicial como um app.' },
      { q: 'Como funciona a assinatura?', a: 'Você escolhe o plano mensal, trimestral ou semestral. A renovação é automática e você cancela quando quiser, direto na sua conta. Nos primeiros 7 dias, se não gostar, devolvemos 100% do valor.' },
    ],
  },
  final: {
    title: 'Dê o próximo passo no seu salto.',
    subtitle: 'Meça, treine na carga certa e veja sua impulsão subir em centímetros.',
    cta: 'Ver planos',
  },
  footer: {
    tagline: 'Ciência do esporte e inteligência artificial para você saltar mais alto.',
    product: 'Produto',
    legal: 'Legal',
    terms: 'Termos de uso',
    privacy: 'Privacidade',
    refund: 'Reembolso',
    rights: 'Todos os direitos reservados.',
  },
  stickyCta: 'Ver planos',
};

const it: LandingCopy = {
  nav: { login: 'Accedi', plans: 'Piani', how: 'Come funziona' },
  hero: {
    titleA: 'Salta',
    highlight: 'più in alto',
    titleB: 'con il carico giusto',
    subtitle: 'L’app misura ogni salto con la fotocamera del telefono e regola il carico a ogni serie, così ti alleni sempre nella zona di massima potenza.',
    cta: 'Vedi i piani',
    secondary: 'Come funziona',
    micro: 'Piani mensile, trimestrale o semestrale • Disdici quando vuoi • Garanzia di 7 giorni',
  },
  phone: {
    greeting: 'Buon allenamento,',
    session: 'Salto con carico',
    setLabel: 'Serie {{n}} di 4',
    jumpLabel: 'altezza del salto',
    zone: 'zona ottimale 18,5–21,5 cm',
    inZone: 'Nella zona ottimale',
    above: 'Sopra la zona',
    below: 'Sotto la zona',
    nextLoad: 'Prossima serie',
    cmj: 'CMJ',
    readiness: 'Check-in',
    ready: 'Pronto',
    takeoff: 'STACCO',
    landing: 'ATTERRAGGIO',
    flight: 'TEMPO DI VOLO',
    calculating: 'Calcolo dell’altezza…',
    slowmo: 'SLOW-MO',
  },
  features: {
    kicker: 'TECNOLOGIA VERTICAM',
    title: 'Tutto ciò che serve per aumentare la tua elevazione.',
    items: [
      {
        title: 'Misura con la fotocamera',
        text: 'Registra in slow-motion. L’IA calcola l’altezza di ogni salto in centimetri.',
        tag: '240 FPS · IA',
        metric: 't = 0,41s  →  20,6 cm',
      },
      {
        title: 'Carico ottimale automatico',
        text: 'L’app trova il peso con cui salti nella zona di massima potenza.',
        tag: 'ZONA OPL',
        metric: 'TARGET 18,5–21,5 cm',
      },
      {
        title: 'Regolazione a ogni serie',
        text: 'Sei uscito dalla zona? La serie successiva aggiorna subito il carico ideale.',
        tag: 'TEMPO REALE',
        metric: '23,4 cm  →  +2 kg  →  20,2 cm ✓',
      },
      {
        title: 'Protezione tendinea',
        text: 'Volume controllato e check del dolore al ginocchio prima di ogni sessione.',
        tag: 'SNC & GINOCCHIO',
        metric: 'SOGLIA FATICA · 10%',
      },
    ],
  },
  discovery: {
    kicker: 'LA SCOPERTA',
    title: 'Esiste un carico esatto che massimizza la tua potenza.',
    text: 'La scienza dello sport dimostra che lo squat jump con carico esprime la massima potenza quando salti intorno ai 20 cm. Ma quel carico cambia ogni giorno in base alla fatica: per questo VertiCam misura ogni singolo salto.',
    statLabel: 'altezza ideale con carico nella zona ottimale',
    curveBadge: 'CURVA DI POTENZA · OPL',
    heavyLabel: 'TROPPO PESANTE',
    lightLabel: 'TROPPO LEGGERO',
    peakLabel: 'PICCO DI POTENZA',
    problems: ['Scheda uguale per tutti', 'Carico scelto a occhio', 'Nessuno misura i tuoi salti'],
  },
  science: {
    heroPill: 'BASATO SU 380 STUDI SCIENTIFICI (PUBMED)',
    kicker: 'SCIENZA VERIFICABILE · PUBMED',
    title: '380 studi scientifici trasformati in 1 algoritmo.',
    text: 'L’algoritmo di VertiCam nasce da 380 studi scientifici di biomeccanica e potenza di salto. Studiandone 1 a settimana ti servirebbero più di 7 anni — e un laboratorio da 10.000 € per applicarli. Noi abbiamo messo tutti i 380 dentro la fotocamera del tuo telefono.',
    statNumber: '380',
    statCaption: 'studi peer-reviewed catalogati con PMID e DOI',
    stats: [
      { value: '380', label: 'studi peer-reviewed su PubMed', accent: 'red' },
      { value: '+7 anni', label: 'studiandone 1 a settimana' },
      { value: '10.000 €', label: 'di laboratorio dentro la tua fotocamera', accent: 'cyan' },
    ],
    cta: 'Esplora i 380 studi su PubMed',
    pillars: [
      { id: 'opl_power_load', label: 'Carico Ottimale OPL', count: 50 },
      { id: 'vbt_velocity_loss', label: 'VBT & Soglia 10%', count: 65 },
      { id: 'cmj_cns_readiness', label: 'SNC & CMJ', count: 65 },
      { id: 'fv_profile_eur', label: 'Profilo F-V & EUR', count: 60 },
      { id: 'camera_flight_time', label: 'Fotocamera & Volo', count: 40 },
      { id: 'patellar_tendon_isometrics', label: 'Tendine Rotuleo', count: 50 },
      { id: 'volleyball_plyometrics', label: 'Pallavolo & Pliometria', count: 50 },
    ],
  },
  how: {
    title: 'Tre passi, solo con il telefono.',
    steps: [
      { title: 'Misura', text: 'Valuta il tuo salto con la fotocamera.' },
      { title: 'Allenati', text: 'Segui il piano con il carico ideale.' },
      { title: 'Migliora', text: 'Rivalutazione ogni mese, in centimetri.' },
    ],
  },
  showcase: {
    title: 'Dentro l’app.',
    items: [
      { title: 'Misura', text: 'Altezza e tempo di volo, fotogramma per fotogramma.' },
      { title: 'Dashboard', text: 'Progressi e routine della settimana.' },
      { title: 'Valutazioni', text: 'CMJ, SJ e rivalutazione mensile.' },
      { title: 'Attivazione', text: 'Riscaldamento guidato prima delle serie.' },
      { title: 'Attrezzatura', text: 'Bilanciere, manubri o zaino zavorrato a casa.' },
    ],
  },
  testimonials: { title: 'Chi si allena già con VertiCam.', gain: '+{{cm}} cm misurati nell’app' },
  pricing: {
    title: 'Scegli il tuo piano.',
    subtitle: 'Accesso completo con tutti i piani.',
    popular: 'IL PIÙ SCELTO',
    plan1: 'Mensile',
    plan3: 'Trimestrale',
    plan6: 'Semestrale',
    save3: 'RISPARMI IL 37%',
    save6: 'RISPARMI IL 50%',
    perDay: 'al giorno',
    perMonth: '/mese',
    billed1: 'addebitato ogni mese',
    billed3: 'addebitato ogni 3 mesi',
    billed6: 'addebitato ogni 6 mesi',
    cta: 'Inizia ora',
    renews: 'Rinnovo automatico. Disdici quando vuoi, con un clic dal tuo account.',
    secure: 'Pagamento sicuro con crittografia SSL',
  },
  guarantee: {
    title: 'Garanzia di 7 giorni',
    text: 'Se non ti piace, per qualsiasi motivo, ti rimborsiamo il 100%.',
  },
  faq: {
    title: 'Domande frequenti.',
    items: [
      { q: 'Mi serve attrezzatura?', a: 'Solo il telefono per registrare e un po’ di peso: bilanciere, manubri o anche uno zaino zavorrato. L’app ti indica il carico giusto per quello che hai.' },
      { q: 'Funziona per i principianti?', a: 'Sì. Ogni atleta parte dalla propria calibrazione iniziale, anche chi si allena già da anni.' },
      { q: 'Come fa il telefono a misurare il salto?', a: 'Registri in slow-motion con tutto il corpo inquadrato. L’IA rileva stacco e atterraggio e calcola l’altezza dal tempo di volo.' },
      { q: 'Devo scaricare un’app?', a: 'No. Funziona direttamente dal browser su iPhone e Android, e puoi aggiungere VertiCam alla schermata Home come un’app.' },
      { q: 'Come funziona l’abbonamento?', a: 'Scegli il piano mensile, trimestrale o semestrale. Il rinnovo è automatico e puoi disdire quando vuoi, direttamente dal tuo account. Nei primi 7 giorni, se non ti convince, ti rimborsiamo il 100%.' },
    ],
  },
  final: {
    title: 'Porta la tua elevazione al livello successivo.',
    subtitle: 'Misura, allenati con il carico giusto e vedi salire il tuo salto, centimetro dopo centimetro.',
    cta: 'Vedi i piani',
  },
  footer: {
    tagline: 'Scienze dello sport e intelligenza artificiale per saltare più in alto.',
    product: 'Prodotto',
    legal: 'Note legali',
    terms: 'Termini d’uso',
    privacy: 'Privacy',
    refund: 'Rimborsi',
    rights: 'Tutti i diritti riservati.',
  },
  stickyCta: 'Vedi i piani',
};

const en: LandingCopy = {
  nav: { login: 'Log in', plans: 'Plans', how: 'How it works' },
  hero: {
    titleA: 'Jump',
    highlight: 'higher',
    titleB: 'with the right load',
    subtitle: 'The app measures every jump with your phone camera and adjusts your load set by set, so you always train in your peak power zone.',
    cta: 'See plans',
    secondary: 'How it works',
    micro: 'Monthly, quarterly, or 6-month plans • Cancel anytime • 7-day guarantee',
  },
  phone: {
    greeting: 'Good session,',
    session: 'Loaded jump',
    setLabel: 'Set {{n}} of 4',
    jumpLabel: 'jump height',
    zone: 'optimal zone 18.5–21.5 cm',
    inZone: 'In the optimal zone',
    above: 'Above the zone',
    below: 'Below the zone',
    nextLoad: 'Next set',
    cmj: 'CMJ',
    readiness: 'Check-in',
    ready: 'Ready',
    takeoff: 'TAKEOFF',
    landing: 'LANDING',
    flight: 'FLIGHT TIME',
    calculating: 'Calculating height…',
    slowmo: 'SLOW-MO',
  },
  features: {
    kicker: 'VERTICAM ENGINE',
    title: 'Everything you need to take your vertical higher.',
    items: [
      {
        title: 'Camera measurement',
        text: 'Record in slow-mo. Our AI measures every jump in centimeters.',
        tag: '240 FPS · AI',
        metric: 't = 0.41s  →  20.6 cm',
      },
      {
        title: 'Automatic optimal load',
        text: 'The app finds the weight that puts you right in your peak power zone.',
        tag: 'OPL ZONE',
        metric: 'TARGET 18.5–21.5 cm',
      },
      {
        title: 'Adjusted every set',
        text: 'Jumped outside the zone? Your next set automatically updates to the right load.',
        tag: 'REAL-TIME',
        metric: '23.4 cm  →  +2 kg  →  20.2 cm ✓',
      },
      {
        title: 'Tendon care',
        text: 'Controlled volume and a quick knee pain check before every session.',
        tag: 'CNS & KNEE',
        metric: 'FATIGUE CUTOFF · 10%',
      },
    ],
  },
  discovery: {
    kicker: 'THE DISCOVERY',
    title: 'There’s one exact load that maximizes your power.',
    text: 'Sports science shows loaded jumps build the most power around a 20 cm jump height. That optimal load shifts daily with fatigue — which is why VertiCam measures every single jump.',
    statLabel: 'target height in your peak power zone',
    curveBadge: 'POWER CURVE · OPL',
    heavyLabel: 'TOO HEAVY · SLOW',
    lightLabel: 'TOO LIGHT · LOW LOAD',
    peakLabel: 'PEAK POWER',
    problems: ['The same program for everyone', 'Guessing the load', 'Never measuring your jumps'],
  },
  science: {
    heroPill: 'BUILT ON 380 PEER-REVIEWED STUDIES (PUBMED)',
    kicker: 'VERIFIABLE SCIENCE · PUBMED',
    title: '380 peer-reviewed studies distilled into 1 algorithm.',
    text: 'VertiCam’s algorithm is built on 380 peer-reviewed studies in biomechanics and jump power. Studying 1 per week would take you over 7 years — plus a $10,000 lab to apply them. We put all 380 inside your phone’s camera.',
    statNumber: '380',
    statCaption: 'peer-reviewed studies indexed with PMID & DOI',
    stats: [
      { value: '380', label: 'peer-reviewed studies on PubMed', accent: 'red' },
      { value: '7+ yrs', label: 'if you studied 1 paper per week' },
      { value: '$10,000', label: 'biomechanics lab inside your camera', accent: 'cyan' },
    ],
    cta: 'Explore all 380 studies on PubMed',
    pillars: [
      { id: 'opl_power_load', label: 'Optimum Power Load', count: 50 },
      { id: 'vbt_velocity_loss', label: 'VBT & 10% Cutoff', count: 65 },
      { id: 'cmj_cns_readiness', label: 'CNS & CMJ Readiness', count: 65 },
      { id: 'fv_profile_eur', label: 'Force-Velocity & EUR', count: 60 },
      { id: 'camera_flight_time', label: 'Camera & Flight Time', count: 40 },
      { id: 'patellar_tendon_isometrics', label: 'Patellar Tendon', count: 50 },
      { id: 'volleyball_plyometrics', label: 'Volleyball & Plyometrics', count: 50 },
    ],
  },
  how: {
    title: 'Three steps, just your phone.',
    steps: [
      { title: 'Measure', text: 'Test your jump with the camera.' },
      { title: 'Train', text: 'Follow the plan at the ideal load.' },
      { title: 'Improve', text: 'Monthly re-tests, tracked in centimeters.' },
    ],
  },
  showcase: {
    title: 'Inside the app.',
    items: [
      { title: 'Measurement', text: 'Height and flight time, frame by frame.' },
      { title: 'Dashboard', text: 'Progress and your weekly routine.' },
      { title: 'Assessments', text: 'CMJ, SJ, and monthly re-tests.' },
      { title: 'Activation', text: 'Guided warm-up before your sets.' },
      { title: 'Equipment', text: 'Barbell, dumbbells, or a weighted backpack.' },
    ],
  },
  testimonials: { title: 'Athletes already training with VertiCam.', gain: '+{{cm}} cm measured in the app' },
  pricing: {
    title: 'Choose your plan.',
    subtitle: 'Full access on every plan.',
    popular: 'MOST POPULAR',
    plan1: 'Monthly',
    plan3: 'Quarterly',
    plan6: '6 months',
    save3: 'SAVE 37%',
    save6: 'SAVE 50%',
    perDay: 'per day',
    perMonth: '/mo',
    billed1: 'billed monthly',
    billed3: 'billed every 3 months',
    billed6: 'billed every 6 months',
    cta: 'Start now',
    renews: 'Renews automatically. Cancel anytime with one click in your account.',
    secure: 'Secure payment with SSL encryption',
  },
  guarantee: {
    title: '7-day guarantee',
    text: 'If you don’t like it, for any reason, we’ll refund 100% of what you paid.',
  },
  faq: {
    title: 'Frequently asked questions.',
    items: [
      { q: 'Do I need equipment?', a: 'Just your phone to record and some weight: a barbell, dumbbells, or even a weighted backpack. The app calculates the right load for whatever you have.' },
      { q: 'Does it work for beginners?', a: 'Yes. Every athlete starts with a personal baseline calibration — whether you’re just starting out or have trained for years.' },
      { q: 'How does a phone measure my jump?', a: 'Record in slow-mo with your full body in frame. The AI detects takeoff and landing and calculates jump height from flight time.' },
      { q: 'Do I have to download an app?', a: 'No. It runs right in your browser on iPhone and Android, and you can add it to your home screen like a native app.' },
      { q: 'How does the subscription work?', a: 'Pick a monthly, quarterly, or 6-month plan. It renews automatically and you can cancel anytime in one click from your account. Not happy in the first 7 days? We’ll refund 100%.' },
    ],
  },
  final: {
    title: 'Take your vertical to the next level.',
    subtitle: 'Measure, train at the right load, and watch your numbers climb, centimeter by centimeter.',
    cta: 'See plans',
  },
  footer: {
    tagline: 'Sports science and artificial intelligence to help you jump higher.',
    product: 'Product',
    legal: 'Legal',
    terms: 'Terms of use',
    privacy: 'Privacy',
    refund: 'Refunds',
    rights: 'All rights reserved.',
  },
  stickyCta: 'See plans',
};

const COPY: Record<LandingLanguage, LandingCopy> = { pt, it, en };

export function toLandingLanguage(lang: SupportedLanguage | string | undefined): LandingLanguage {
  return lang === 'pt' || lang === 'it' ? lang : 'en';
}

export function getLandingCopy(lang: SupportedLanguage | string | undefined): LandingCopy {
  return COPY[toLandingLanguage(lang)];
}
