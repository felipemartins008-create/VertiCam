import { SupportedLanguage } from './appTranslations';

/**
 * Textos da landing page (/lp). Português, italiano e inglês; outros idiomas caem no inglês.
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
  nav: { login: string; seePlans: string };
  hero: {
    badge: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    cta: string;
    micro: string;
    imageCaption: string;
    before: string;
    after: string;
  };
  problem: { kicker: string; title: string; items: Array<{ title: string; text: string }> };
  mechanism: {
    kicker: string;
    title: string;
    body: string;
    body2: string;
    stats: Array<{ value: string; label: string }>;
  };
  how: { kicker: string; title: string; steps: Array<{ title: string; text: string }>; note: string };
  compare: {
    kicker: string;
    title: string;
    oldLabel: string;
    newLabel: string;
    rows: Array<{ feature: string; old: string; modern: string }>;
    costFeature: string;
    costOld: string;
    costNew: string; // usa {{price}}
  };
  showcase: { kicker: string; title: string; items: Array<{ title: string; text: string }> };
  includes: { kicker: string; title: string; items: string[] };
  forWho: { kicker: string; title: string; items: string[] };
  testimonials: { kicker: string; title: string; gain: string };
  pricing: {
    kicker: string;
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
  faq: { kicker: string; title: string; items: Array<{ q: string; a: string }> };
  final: { title: string; subtitle: string; cta: string };
  footer: { terms: string; privacy: string; refund: string; rights: string };
  stickyCta: string;
}

const pt: LandingCopy = {
  nav: { login: 'Entrar', seePlans: 'Ver planos' },
  hero: {
    badge: 'MÉTODO CIENTÍFICO + CÂMERA DO CELULAR',
    title: 'Salte mais alto treinando na',
    titleAccent: 'carga exata que gera mais potência',
    subtitle:
      'O VertiCam mede cada salto pela câmera do seu celular e ajusta a carga série por série, para você treinar sempre na zona ideal de potência. Sem achismo e sem sobrecarregar os tendões.',
    cta: 'QUERO SALTAR MAIS ALTO',
    micro: 'Funciona no seu celular • Cancele quando quiser • 7 dias de garantia',
    imageCaption: 'Imagem ilustrativa',
    before: 'ANTES',
    after: 'DEPOIS',
  },
  problem: {
    kicker: 'O PROBLEMA',
    title: 'Por que a maioria dos atletas para de evoluir no salto',
    items: [
      { title: 'Treino genérico', text: 'Fichas iguais para todo mundo ignoram o seu nível, o seu peso e o seu cansaço do dia.' },
      { title: 'Carga no chute', text: 'Pesado demais deixa o salto lento. Leve demais não gera estímulo. Sem medir, você erra quase sempre.' },
      { title: 'Volume sem controle', text: 'Saltar demais, sem controle, sobrecarrega o tendão patelar e termina em dor e pausa forçada.' },
      { title: 'Nenhuma medição', text: 'Se você não mede o salto, não sabe se está evoluindo, parado ou regredindo.' },
    ],
  },
  mechanism: {
    kicker: 'A DESCOBERTA',
    title: 'Existe uma carga em que suas pernas produzem a potência máxima',
    body:
      'Pesquisas em ciência do esporte mostram que o salto com carga gera mais potência quando você salta em torno de 20 cm com o peso. É a carga ótima de potência: acima dela o movimento fica lento, abaixo dela o estímulo some.',
    body2:
      'O problema é que essa carga muda de um dia para o outro, conforme o seu cansaço. Sem medir cada salto, é impossível acertar. É isso que o VertiCam resolve.',
    stats: [
      { value: '~20 cm', label: 'altura do salto com carga na zona ótima' },
      { value: 'Cada série', label: 'é medida e a carga é ajustada' },
      { value: 'Centenas', label: 'de estudos científicos sustentam o método' },
    ],
  },
  how: {
    kicker: 'COMO FUNCIONA',
    title: 'Três passos, só com o seu celular',
    steps: [
      { title: 'Meça seu salto', text: 'Filme seu salto em câmera lenta. A IA encontra a decolagem e o pouso e calcula sua altura em centímetros.' },
      { title: 'Receba sua carga ideal', text: 'O app calcula com quanto peso você salta na zona ótima, com barra, halteres ou até uma mochila em casa.' },
      { title: 'Treine com ajuste a cada série', text: 'Cada salto é monitorado. Saltou acima ou abaixo da zona? A próxima série já vem com a carga corrigida.' },
    ],
    note: 'Todo mês uma nova avaliação mostra a sua evolução em centímetros.',
  },
  compare: {
    kicker: 'A DIFERENÇA',
    title: 'VertiCam x treino tradicional',
    oldLabel: 'Tradicional',
    newLabel: 'VertiCam',
    rows: [
      { feature: 'Medição do salto', old: 'No olho', modern: 'Câmera com IA, em centímetros' },
      { feature: 'Carga', old: 'Ficha fixa', modern: 'Ajustada a cada série' },
      { feature: 'Cansaço do dia', old: 'Ignorado', modern: 'Check-in de prontidão antes do treino' },
      { feature: 'Tendões', old: 'Volume sem controle', modern: 'Volume controlado e checagem de dor no joelho' },
    ],
    costFeature: 'Custo',
    costOld: 'R$ 150–250 por hora com preparador',
    costNew: 'A partir de {{price}} por dia',
  },
  showcase: {
    kicker: 'POR DENTRO DO APP',
    title: 'Um preparador físico de bolso',
    items: [
      { title: 'Medição pela câmera', text: 'Altura e tempo de voo de cada salto, quadro a quadro.' },
      { title: 'Seu painel', text: 'Evolução do salto e rotina da semana.' },
      { title: 'Avaliações', text: 'CMJ, SJ e reavaliação mensal.' },
      { title: 'Ativação guiada', text: 'Aquecimento neural antes das séries principais.' },
      { title: 'Equipamento e tendão', text: 'Use o peso que você tem; o app checa seu joelho antes de treinar.' },
    ],
  },
  includes: {
    kicker: 'O QUE VOCÊ RECEBE',
    title: 'Tudo incluso no seu plano',
    items: [
      'Avaliação do salto pela câmera com IA',
      'Plano de treino personalizado para o seu nível',
      'Ajuste automático da carga a cada série',
      'Check-in de prontidão antes de cada treino',
      'Instruções em vídeo de cada exercício',
      'Cuidado com os tendões e controle de dor no joelho',
      'Reavaliação mensal e gráficos da sua evolução',
    ],
  },
  forWho: {
    kicker: 'PARA QUEM É',
    title: 'Feito para quem quer atacar e bloquear mais alto',
    items: [
      'Jogadores de vôlei de quadra ou de praia',
      'Iniciantes e experientes: todos começam pela calibração do método',
      'Quem treina na academia ou em casa',
    ],
  },
  testimonials: { kicker: 'RESULTADOS REAIS', title: 'Quem já treina com o VertiCam', gain: '+{{cm}} cm medidos no app' },
  pricing: {
    kicker: 'ESCOLHA SEU PLANO',
    title: 'Comece hoje',
    subtitle: 'Acesso completo ao VertiCam em todos os planos.',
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
    cta: 'COMEÇAR AGORA',
    renews: 'Renovação automática. Cancele quando quiser, com um clique na sua conta.',
    secure: 'Pagamento seguro com criptografia SSL',
  },
  guarantee: {
    title: 'Garantia de 7 dias',
    text: 'Experimente o VertiCam por 7 dias. Se não gostar, por qualquer motivo, devolvemos 100% do valor.',
  },
  faq: {
    kicker: 'DÚVIDAS',
    title: 'Perguntas frequentes',
    items: [
      { q: 'Preciso de equipamento?', a: 'Você precisa do celular para filmar os saltos e de algum peso: barra, halteres ou até uma mochila com peso. O app indica a carga certa para o que você tem.' },
      { q: 'Funciona para iniciantes?', a: 'Sim. Todo atleta começa pela calibração do método, inclusive quem já treina há anos. As cargas partem do seu nível medido.' },
      { q: 'Como o celular mede o salto?', a: 'Você filma o salto em câmera lenta com o corpo inteiro aparecendo. A IA encontra o instante em que os pés saem e voltam ao chão e calcula a altura pelo tempo de voo.' },
      { q: 'Preciso baixar algum aplicativo?', a: 'Não. O VertiCam funciona no navegador do iPhone e do Android, e você pode adicioná-lo à tela inicial como um app.' },
      { q: 'Em quanto tempo vejo resultado?', a: 'Depende do seu nível e da frequência de treino. A diferença é que você acompanha a evolução em centímetros a cada avaliação, em vez de adivinhar.' },
      { q: 'Como cancelo?', a: 'Direto na sua conta, a qualquer momento. Você continua com acesso até o fim do período pago.' },
    ],
  },
  final: {
    title: 'Pare de treinar no escuro',
    subtitle: 'Meça cada salto, treine na carga certa e veja sua impulsão subir em centímetros.',
    cta: 'QUERO SALTAR MAIS ALTO',
  },
  footer: { terms: 'Termos de Serviço', privacy: 'Política de Privacidade', refund: 'Reembolso', rights: 'Todos os direitos reservados.' },
  stickyCta: 'VER PLANOS',
};

const it: LandingCopy = {
  nav: { login: 'Accedi', seePlans: 'Vedi i piani' },
  hero: {
    badge: 'METODO SCIENTIFICO + FOTOCAMERA DEL TELEFONO',
    title: 'Salta più in alto allenandoti con il',
    titleAccent: 'carico esatto che genera più potenza',
    subtitle:
      'VertiCam misura ogni salto con la fotocamera del tuo telefono e regola il carico serie dopo serie, così ti alleni sempre nella zona di potenza ideale. Senza tirare a indovinare e senza sovraccaricare i tendini.',
    cta: 'VOGLIO SALTARE PIÙ IN ALTO',
    micro: 'Funziona sul tuo telefono • Disdici quando vuoi • Garanzia di 7 giorni',
    imageCaption: 'Immagine illustrativa',
    before: 'PRIMA',
    after: 'DOPO',
  },
  problem: {
    kicker: 'IL PROBLEMA',
    title: 'Perché la maggior parte degli atleti smette di migliorare nel salto',
    items: [
      { title: 'Allenamento generico', text: 'Schede uguali per tutti ignorano il tuo livello, il tuo peso e la stanchezza del giorno.' },
      { title: 'Carico a occhio', text: 'Troppo pesante rende il salto lento. Troppo leggero non dà stimolo. Senza misurare, sbagli quasi sempre.' },
      { title: 'Volume senza controllo', text: 'Saltare troppo, senza controllo, sovraccarica il tendine rotuleo e finisce con dolore e stop forzati.' },
      { title: 'Nessuna misurazione', text: 'Se non misuri il salto, non sai se stai migliorando, se sei fermo o se stai peggiorando.' },
    ],
  },
  mechanism: {
    kicker: 'LA SCOPERTA',
    title: 'Esiste un carico con cui le tue gambe producono la massima potenza',
    body:
      'La ricerca nelle scienze dello sport mostra che il salto con carico genera più potenza quando salti circa 20 cm con il peso. È il carico ottimale di potenza: sopra, il movimento diventa lento; sotto, lo stimolo sparisce.',
    body2:
      'Il problema è che questo carico cambia da un giorno all’altro in base alla tua stanchezza. Senza misurare ogni salto è impossibile azzeccarlo. Ed è proprio questo che risolve VertiCam.',
    stats: [
      { value: '~20 cm', label: 'altezza del salto con carico nella zona ottimale' },
      { value: 'Ogni serie', label: 'viene misurata e il carico regolato' },
      { value: 'Centinaia', label: 'di studi scientifici alla base del metodo' },
    ],
  },
  how: {
    kicker: 'COME FUNZIONA',
    title: 'Tre passi, solo con il tuo telefono',
    steps: [
      { title: 'Misura il tuo salto', text: 'Filma il salto al rallentatore. L’IA trova lo stacco e l’atterraggio e calcola la tua altezza in centimetri.' },
      { title: 'Ricevi il tuo carico ideale', text: 'L’app calcola con quanto peso salti nella zona ottimale: bilanciere, manubri o anche uno zaino a casa.' },
      { title: 'Allenati con regolazioni a ogni serie', text: 'Ogni salto viene monitorato. Sei andato sopra o sotto la zona? La serie successiva ha già il carico corretto.' },
    ],
    note: 'Ogni mese una nuova valutazione ti mostra i progressi in centimetri.',
  },
  compare: {
    kicker: 'LA DIFFERENZA',
    title: 'VertiCam vs allenamento tradizionale',
    oldLabel: 'Tradizionale',
    newLabel: 'VertiCam',
    rows: [
      { feature: 'Misura del salto', old: 'A occhio', modern: 'Fotocamera con IA, in centimetri' },
      { feature: 'Carico', old: 'Scheda fissa', modern: 'Regolato a ogni serie' },
      { feature: 'Stanchezza del giorno', old: 'Ignorata', modern: 'Check-in di prontezza prima dell’allenamento' },
      { feature: 'Tendini', old: 'Volume senza controllo', modern: 'Volume controllato e verifica del dolore al ginocchio' },
    ],
    costFeature: 'Costo',
    costOld: 'Preparatore atletico pagato a ora',
    costNew: 'Da {{price}} al giorno',
  },
  showcase: {
    kicker: 'DENTRO L’APP',
    title: 'Un preparatore atletico in tasca',
    items: [
      { title: 'Misura con la fotocamera', text: 'Altezza e tempo di volo di ogni salto, fotogramma per fotogramma.' },
      { title: 'La tua dashboard', text: 'Progressi del salto e routine della settimana.' },
      { title: 'Valutazioni', text: 'CMJ, SJ e rivalutazione mensile.' },
      { title: 'Attivazione guidata', text: 'Riscaldamento neurale prima delle serie principali.' },
      { title: 'Attrezzatura e tendine', text: 'Usa il peso che hai; l’app controlla il ginocchio prima di allenarti.' },
    ],
  },
  includes: {
    kicker: 'COSA RICEVI',
    title: 'Tutto incluso nel tuo piano',
    items: [
      'Valutazione del salto con la fotocamera e l’IA',
      'Piano di allenamento personalizzato sul tuo livello',
      'Regolazione automatica del carico a ogni serie',
      'Check-in di prontezza prima di ogni allenamento',
      'Istruzioni video per ogni esercizio',
      'Cura dei tendini e controllo del dolore al ginocchio',
      'Rivalutazione mensile e grafici dei tuoi progressi',
    ],
  },
  forWho: {
    kicker: 'PER CHI È',
    title: 'Pensato per chi vuole attaccare e murare più in alto',
    items: [
      'Pallavolisti indoor e di beach volley',
      'Principianti ed esperti: tutti partono dalla calibrazione del metodo',
      'Chi si allena in palestra o a casa',
    ],
  },
  testimonials: { kicker: 'RISULTATI REALI', title: 'Chi si allena già con VertiCam', gain: '+{{cm}} cm misurati nell’app' },
  pricing: {
    kicker: 'SCEGLI IL TUO PIANO',
    title: 'Inizia oggi',
    subtitle: 'Accesso completo a VertiCam in tutti i piani.',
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
    cta: 'INIZIA ORA',
    renews: 'Rinnovo automatico. Disdici quando vuoi, con un clic dal tuo account.',
    secure: 'Pagamento sicuro con crittografia SSL',
  },
  guarantee: {
    title: 'Garanzia di 7 giorni',
    text: 'Prova VertiCam per 7 giorni. Se non ti piace, per qualsiasi motivo, ti rimborsiamo il 100%.',
  },
  faq: {
    kicker: 'DOMANDE',
    title: 'Domande frequenti',
    items: [
      { q: 'Mi serve attrezzatura?', a: 'Ti serve il telefono per filmare i salti e un po’ di peso: bilanciere, manubri o anche uno zaino con peso. L’app ti indica il carico giusto per quello che hai.' },
      { q: 'Funziona per i principianti?', a: 'Sì. Ogni atleta parte dalla calibrazione del metodo, anche chi si allena da anni. I carichi partono dal tuo livello misurato.' },
      { q: 'Come fa il telefono a misurare il salto?', a: 'Filmi il salto al rallentatore con tutto il corpo inquadrato. L’IA trova l’istante in cui i piedi lasciano e ritoccano il suolo e calcola l’altezza dal tempo di volo.' },
      { q: 'Devo scaricare un’app?', a: 'No. VertiCam funziona nel browser di iPhone e Android, e puoi aggiungerlo alla schermata Home come un’app.' },
      { q: 'In quanto tempo vedo i risultati?', a: 'Dipende dal tuo livello e da quanto ti alleni. La differenza è che segui i progressi in centimetri a ogni valutazione, invece di andare a intuito.' },
      { q: 'Come disdico?', a: 'Direttamente dal tuo account, in qualsiasi momento. Mantieni l’accesso fino alla fine del periodo pagato.' },
    ],
  },
  final: {
    title: 'Smetti di allenarti al buio',
    subtitle: 'Misura ogni salto, allenati con il carico giusto e guarda la tua elevazione salire in centimetri.',
    cta: 'VOGLIO SALTARE PIÙ IN ALTO',
  },
  footer: { terms: 'Termini di servizio', privacy: 'Informativa sulla privacy', refund: 'Rimborsi', rights: 'Tutti i diritti riservati.' },
  stickyCta: 'VEDI I PIANI',
};

const en: LandingCopy = {
  nav: { login: 'Log in', seePlans: 'See plans' },
  hero: {
    badge: 'SCIENCE-BASED METHOD + YOUR PHONE CAMERA',
    title: 'Jump higher by training at the',
    titleAccent: 'exact load that builds the most power',
    subtitle:
      'VertiCam measures every jump with your phone camera and adjusts the load set by set, so you always train in the ideal power zone. No guesswork, and no overloading your tendons.',
    cta: 'I WANT TO JUMP HIGHER',
    micro: 'Works on your phone • Cancel anytime • 7-day guarantee',
    imageCaption: 'Illustrative image',
    before: 'BEFORE',
    after: 'AFTER',
  },
  problem: {
    kicker: 'THE PROBLEM',
    title: 'Why most athletes stop improving their vertical',
    items: [
      { title: 'Generic programs', text: 'One-size-fits-all plans ignore your level, your body weight and how tired you are today.' },
      { title: 'Guessing the load', text: 'Too heavy makes the jump slow. Too light gives no stimulus. Without measuring, you get it wrong almost every time.' },
      { title: 'Uncontrolled volume', text: 'Too many jumps without control overload the patellar tendon and end in pain and forced breaks.' },
      { title: 'No measurement', text: 'If you don’t measure your jump, you can’t tell whether you’re improving, stuck or going backwards.' },
    ],
  },
  mechanism: {
    kicker: 'THE DISCOVERY',
    title: 'There is a load at which your legs produce maximum power',
    body:
      'Sports science research shows that loaded jumps produce the most power when you jump about 20 cm with the weight. That’s the optimal power load: above it the movement gets slow, below it the stimulus fades.',
    body2:
      'The catch is that this load changes from one day to the next with your fatigue. Without measuring every jump, you can’t hit it. That’s exactly what VertiCam solves.',
    stats: [
      { value: '~20 cm', label: 'loaded jump height in the optimal zone' },
      { value: 'Every set', label: 'is measured and the load adjusted' },
      { value: 'Hundreds', label: 'of scientific studies behind the method' },
    ],
  },
  how: {
    kicker: 'HOW IT WORKS',
    title: 'Three steps, just your phone',
    steps: [
      { title: 'Measure your jump', text: 'Film your jump in slow motion. The AI finds takeoff and landing and calculates your height in centimeters.' },
      { title: 'Get your ideal load', text: 'The app works out how much weight puts you in the optimal zone: barbell, dumbbells or even a backpack at home.' },
      { title: 'Train with set-by-set adjustments', text: 'Every jump is tracked. Jumped above or below the zone? The next set already comes with the corrected load.' },
    ],
    note: 'A new assessment every month shows your progress in centimeters.',
  },
  compare: {
    kicker: 'THE DIFFERENCE',
    title: 'VertiCam vs traditional training',
    oldLabel: 'Traditional',
    newLabel: 'VertiCam',
    rows: [
      { feature: 'Jump measurement', old: 'Eyeballed', modern: 'AI camera, in centimeters' },
      { feature: 'Load', old: 'Fixed program', modern: 'Adjusted every set' },
      { feature: 'Daily fatigue', old: 'Ignored', modern: 'Readiness check-in before training' },
      { feature: 'Tendons', old: 'Uncontrolled volume', modern: 'Controlled volume and knee pain check' },
    ],
    costFeature: 'Cost',
    costOld: 'Paying a coach by the hour',
    costNew: 'From {{price}} per day',
  },
  showcase: {
    kicker: 'INSIDE THE APP',
    title: 'A strength coach in your pocket',
    items: [
      { title: 'Camera measurement', text: 'Height and flight time of every jump, frame by frame.' },
      { title: 'Your dashboard', text: 'Jump progress and your weekly routine.' },
      { title: 'Assessments', text: 'CMJ, SJ and a monthly re-test.' },
      { title: 'Guided activation', text: 'Neural warm-up before your main sets.' },
      { title: 'Equipment and tendon', text: 'Use the weight you have; the app checks your knee before you train.' },
    ],
  },
  includes: {
    kicker: 'WHAT YOU GET',
    title: 'Everything included in your plan',
    items: [
      'AI camera jump assessment',
      'Training plan personalized to your level',
      'Automatic load adjustment every set',
      'Readiness check-in before every session',
      'Video instructions for every exercise',
      'Tendon care and knee pain monitoring',
      'Monthly re-test and progress charts',
    ],
  },
  forWho: {
    kicker: 'WHO IT’S FOR',
    title: 'Built for players who want to hit and block higher',
    items: [
      'Indoor and beach volleyball players',
      'Beginners and experienced athletes: everyone starts with the method’s calibration',
      'Whether you train at the gym or at home',
    ],
  },
  testimonials: { kicker: 'REAL RESULTS', title: 'Athletes already training with VertiCam', gain: '+{{cm}} cm measured in the app' },
  pricing: {
    kicker: 'CHOOSE YOUR PLAN',
    title: 'Start today',
    subtitle: 'Full access to VertiCam on every plan.',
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
    cta: 'START NOW',
    renews: 'Renews automatically. Cancel anytime with one click in your account.',
    secure: 'Secure payment with SSL encryption',
  },
  guarantee: {
    title: '7-day guarantee',
    text: 'Try VertiCam for 7 days. If you don’t like it, for any reason, we’ll refund 100% of what you paid.',
  },
  faq: {
    kicker: 'QUESTIONS',
    title: 'Frequently asked questions',
    items: [
      { q: 'Do I need equipment?', a: 'You need your phone to film your jumps and some weight: a barbell, dumbbells or even a backpack with weight in it. The app tells you the right load for what you have.' },
      { q: 'Does it work for beginners?', a: 'Yes. Every athlete starts with the method’s calibration, even if they’ve trained for years. Loads start from your measured level.' },
      { q: 'How does a phone measure my jump?', a: 'You film the jump in slow motion with your whole body in frame. The AI finds the moment your feet leave and touch the ground and calculates the height from flight time.' },
      { q: 'Do I have to download an app?', a: 'No. VertiCam runs in the browser on iPhone and Android, and you can add it to your home screen like an app.' },
      { q: 'How soon will I see results?', a: 'It depends on your level and how often you train. The difference is that you track your progress in centimeters at every assessment instead of guessing.' },
      { q: 'How do I cancel?', a: 'Right in your account, anytime. You keep access until the end of the period you paid for.' },
    ],
  },
  final: {
    title: 'Stop training in the dark',
    subtitle: 'Measure every jump, train at the right load and watch your vertical go up in centimeters.',
    cta: 'I WANT TO JUMP HIGHER',
  },
  footer: { terms: 'Terms of Service', privacy: 'Privacy Policy', refund: 'Refunds', rights: 'All rights reserved.' },
  stickyCta: 'SEE PLANS',
};

const COPY: Record<LandingLanguage, LandingCopy> = { pt, it, en };

export function toLandingLanguage(lang: SupportedLanguage | string | undefined): LandingLanguage {
  return lang === 'pt' || lang === 'it' ? lang : 'en';
}

export function getLandingCopy(lang: SupportedLanguage | string | undefined): LandingCopy {
  return COPY[toLandingLanguage(lang)];
}
