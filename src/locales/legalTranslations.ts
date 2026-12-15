import { SupportedLanguage } from './appTranslations';

export type LegalDocTab = 'privacy' | 'terms' | 'refund';

export interface LegalSection {
  title: string;
  body: string;
}

export interface LegalDictionary {
  backToApp: string;
  lastUpdated: string;
  contactLabel: string;
  tabs: {
    privacy: string;
    terms: string;
    refund: string;
  };
  footerLinks: {
    privacy: string;
    terms: string;
    refund: string;
  };
  profileCardTitle: string;
  profileCardSubtitle: string;
  docs: Record<LegalDocTab, {
    heading: string;
    intro: string;
    sections: LegalSection[];
  }>;
}

export const SUPPORT_EMAIL = 'appverticam@gmail.com';

export const LEGAL_TRANSLATIONS: Record<SupportedLanguage, LegalDictionary> = {
  pt: {
    backToApp: 'Voltar ao VertiCam',
    lastUpdated: 'Última atualização: Dezembro de 2026',
    contactLabel: 'Contato do Encarregado de Dados (DPO) e Suporte:',
    tabs: {
      privacy: 'Privacidade',
      terms: 'Termos',
      refund: 'Cancelamento',
    },
    footerLinks: {
      privacy: 'Política de Privacidade',
      terms: 'Termos de Uso',
      refund: 'Cancelamento e Reembolso',
    },
    profileCardTitle: 'Legal & Privacidade',
    profileCardSubtitle: 'GDPR / LGPD, Termos de Uso e Política de Cancelamento',
    docs: {
      privacy: {
        heading: 'Política de Privacidade (LGPD & GDPR)',
        intro:
          'A VertiCam respeita a sua privacidade e protege os seus dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD — Brasil) e o Regulamento Geral sobre a Proteção de Dados da União Europeia (GDPR — Reg. UE 2016/679).',
        sections: [
          {
            title: '1. Dados que Coletamos',
            body: 'Coletamos apenas os dados necessários para personalizar seu programa de impulsão vertical: nome, e-mail de cadastro, idade, altura, peso, posição esportiva, metas de salto e histórico de avaliações/treinos. Também detectamos o idioma do navegador e o país aproximado via endereço IP exclusivamente para exibir a moeda local correta.',
          },
          {
            title: '2. Uso da Câmera e Análise do Salto',
            body: 'A medição do salto pela câmera é feita no seu próprio aparelho: as imagens não são enviadas para lugar nenhum para calcular o tempo de voo e a altura. Só se você ativar no Perfil a opção “Ajudar a melhorar a IA” guardamos pequenos recortes anônimos da região dos pés (sem rosto) dos saltos que você confirmou, para treinar a detecção automática (veja a seção sobre fornecedores). Nunca vendemos seus vídeos ou imagens.',
          },
          {
            title: '3. Pagamentos Seguros (Stripe)',
            body: 'Todos os pagamentos (cartão, Apple Pay, Google Pay e, no Brasil, Pix) são processados de forma criptografada pela Stripe (certificação PCI-DSS Nível 1). A VertiCam nunca armazena o número completo do seu cartão nem o código de segurança.',
          },
          {
            title: '4. Cookies, Armazenamento Local e Métricas',
            body: 'Usamos o armazenamento local do navegador para manter sua sessão ativa, salvar seu idioma e preservar o progresso do treino. Cookies de marketing só com a sua permissão (veja a seção sobre fornecedores).',
          },
          {
            title: '5. Seus Direitos (Acesso, Exclusão e Portabilidade)',
            body: 'Você tem o direito de solicitar acesso, correção, portabilidade ou exclusão definitiva da sua conta e de todos os seus dados pessoais a qualquer momento, bem como revogar o consentimento, enviando um e-mail para appverticam@gmail.com.',
          },
          {
            title: '6. Responsável pelos Dados',
            body: 'O controlador dos dados é Felipe Martins (VertiCam), Jundiaí/SP, Brasil. Contato: appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Termos e Condições de Uso',
        intro:
          'Ao acessar ou assinar o VertiCam, você concorda com os presentes Termos e Condições de Uso do aplicativo web e móvel.',
        sections: [
          {
            title: '1. Objeto do Serviço',
            body: 'O VertiCam oferece avaliação de salto vertical assistida por visão computacional e programas digitais adaptativos de treinamento físico voltados ao desenvolvimento de potência e impulsão vertical.',
          },
          {
            title: '2. Assinatura e Renovação Automática',
            body: 'Os planos pagos (mensal, trimestral ou semestral) são cobrados de forma recorrente conforme a periodicidade escolhida no checkout, renovando-se automaticamente ao final de cada ciclo até que sejam cancelados pelo usuário antes da data de renovação.',
          },
          {
            title: '3. Aviso de Saúde e Atividade Física',
            body: 'O VertiCam é uma ferramenta educacional e de treinamento esportivo e não substitui orientação médica ou fisioterapêutica. Consulte um profissional de saúde antes de iniciar treinos intensos, especialmente em caso de lesões prévias.',
          },
          {
            title: '4. Propriedade Intelectual',
            body: 'Todo o conteúdo, código, algoritmos, textos e ilustrações do VertiCam são protegidos por direitos autorais e destinam-se exclusivamente ao uso pessoal e intransferível do assinante.',
          },
        ],
      },
      refund: {
        heading: 'Política de Cancelamento e Reembolso',
        intro:
          'Transparência total para que você tenha controle completo sobre sua assinatura VertiCam.',
        sections: [
          {
            title: '1. Cancelamento a Qualquer Momento',
            body: 'Você pode cancelar a renovação automática da sua assinatura a qualquer momento, sem multas ou taxas ocultas, antes da próxima data de cobrança. O acesso permanece ativo até o fim do período já pago.',
          },
          {
            title: '2. Direito de Arrependimento e Garantia',
            body: 'Respeitamos integralmente o prazo legal de arrependimento aplicável (7 dias no Brasil pelo CDC e 14 dias na União Europeia) e oferecemos suporte ágil caso você tenha qualquer problema com sua assinatura.',
          },
          {
            title: '3. Como Solicitar Cancelamento ou Reembolso',
            body: 'Basta enviar um e-mail para appverticam@gmail.com informando o e-mail utilizado na compra. Nossa equipe responde em até 24 horas úteis.',
          },
        ],
      },
    },
  },

  it: {
    backToApp: 'Torna a VertiCam',
    lastUpdated: 'Ultimo aggiornamento: Dicembre 2026',
    contactLabel: 'Contatto Titolare del Trattamento (GDPR) e Supporto:',
    tabs: {
      privacy: 'Privacy',
      terms: 'Termini',
      refund: 'Rimborsi',
    },
    footerLinks: {
      privacy: 'Informativa sulla Privacy',
      terms: 'Termini e Condizioni',
      refund: 'Cancellazione e Rimborsi',
    },
    profileCardTitle: 'Legale & Privacy (GDPR)',
    profileCardSubtitle: 'Informativa sulla Privacy, Termini e Cancellazione',
    docs: {
      privacy: {
        heading: 'Informativa sulla Privacy (GDPR — Reg. UE 2016/679)',
        intro:
          'VertiCam tutela i tuoi dati personali nel pieno rispetto del Regolamento Generale sulla Protezione dei Dati dell’Unione Europea (GDPR — Regolamento UE 2016/679) e della normativa italiana vigente.',
        sections: [
          {
            title: '1. Dati Personali Raccolti',
            body: 'Raccogliamo esclusivamente i dati necessari per personalizzare il tuo piano di elevazione verticale: nome, indirizzo e-mail, età, altezza, peso, ruolo sportivo, obiettivi di salto e storico dei test e degli allenamenti. Rileviamo inoltre la lingua del browser e il Paese approssimativo tramite indirizzo IP al solo scopo di mostrare la valuta corretta (€ EUR in Italia e UE).',
          },
          {
            title: '2. Fotocamera e Analisi del Salto',
            body: 'La misurazione del salto con la fotocamera avviene sul tuo dispositivo: le immagini non vengono inviate da nessuna parte per calcolare tempo di volo e altezza. Solo se attivi nel Profilo l’opzione “Aiuta a migliorare l’IA” conserviamo piccoli ritagli anonimi della zona dei piedi (senza volto) dei salti che hai confermato, per addestrare il rilevamento automatico (vedi la sezione sui fornitori). Non vendiamo mai i tuoi video o le tue immagini.',
          },
          {
            title: '3. Pagamenti Sicuri tramite Stripe',
            body: 'Tutti i pagamenti (carta, Apple Pay e Google Pay) sono elaborati in modo crittografato tramite Stripe (certificazione PCI-DSS Livello 1). VertiCam non memorizza mai i dati completi della tua carta di pagamento.',
          },
          {
            title: '4. Cookie, Archivio Locale e Misurazione',
            body: 'Utilizziamo la memoria locale del browser per mantenere attiva la sessione, salvare la lingua selezionata e conservare i progressi degli allenamenti. Cookie di marketing solo con il tuo consenso (vedi la sezione sui fornitori). Alcuni fornitori possono trattare i dati anche fuori dall’UE, con le garanzie previste dal GDPR.',
          },
          {
            title: '5. Diritti dell’Interessato (Artt. 15–22 GDPR)',
            body: 'Hai il diritto di accedere ai tuoi dati, chiederne la rettifica, la portabilità, la limitazione o la cancellazione definitiva (“diritto all’oblio”), nonché revocare il consenso in qualsiasi momento scrivendo a appverticam@gmail.com. Hai inoltre il diritto di proporre reclamo al Garante per la protezione dei dati personali.',
          },
          {
            title: '6. Titolare del Trattamento',
            body: 'Il titolare del trattamento è Felipe Martins (VertiCam), Jundiaí/SP, Brasile. Contatto: appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Termini e Condizioni di Servizio',
        intro:
          'Accedendo o sottoscrivendo un abbonamento su VertiCam, accetti i presenti Termini e Condizioni di utilizzo della piattaforma digitale.',
        sections: [
          {
            title: '1. Descrizione del Servizio',
            body: 'VertiCam è una piattaforma digitale di analisi del salto verticale e programmazione atletica adattiva pensata per aiutare atleti di pallavolo, basket e altri sport a migliorare l’elevazione.',
          },
          {
            title: '2. Abbonamento e Rinnovo Automatico',
            body: 'I piani in abbonamento (1, 3 o 6 mesi) prevedono il rinnovo automatico alla scadenza del periodo selezionato, al prezzo indicato al momento del checkout, salvo disdetta effettuata prima della data di rinnovo successivo.',
          },
          {
            title: '3. Esclusione di Responsabilità Medica',
            body: 'I contenuti e i piani di allenamento di VertiCam hanno finalità sportive ed educative e non sostituiscono il parere di un medico o fisioterapista. Consulta un professionista sanitario prima di iniziare attività intense o in presenza di infortuni.',
          },
          {
            title: '4. Proprietà Intellettuale',
            body: 'Tutti i contenuti, algoritmi, grafiche e programmi di VertiCam sono protetti da diritto d’autore e concessi esclusivamente per uso personale e non commerciale.',
          },
        ],
      },
      refund: {
        heading: 'Politica di Cancellazione e Rimborso',
        intro:
          'Gestisci il tuo abbonamento VertiCam in totale trasparenza, senza vincoli nascosti.',
        sections: [
          {
            title: '1. Disdetta in Qualsiasi Momento',
            body: 'Puoi annullare il rinnovo automatico in qualsiasi momento prima della scadenza del ciclo di fatturazione corrente, senza alcuna penale. Continuerai ad avere accesso completo fino al termine del periodo già pagato.',
          },
          {
            title: '2. Diritto di Recesso UE (14 Giorni)',
            body: 'Hai 14 giorni dal primo pagamento per chiedere il rimborso del 100%, per qualsiasi motivo, come previsto anche dal diritto di recesso della Direttiva Europea sui diritti dei consumatori (2011/83/UE) e dal Codice del Consumo italiano. Basta scrivere a appverticam@gmail.com: rimborsiamo e annulliamo l’abbonamento.',
          },
          {
            title: '3. Come Richiedere Assistenza o Cancellazione',
            body: 'Scrivi a appverticam@gmail.com indicando l’indirizzo e-mail utilizzato in fase di acquisto. Il nostro supporto risponde entro 24 ore lavorative.',
          },
        ],
      },
    },
  },

  en: {
    backToApp: 'Back to VertiCam',
    lastUpdated: 'Last updated: December 2026',
    contactLabel: 'Data Protection (GDPR) & Support Contact:',
    tabs: {
      privacy: 'Privacy',
      terms: 'Terms',
      refund: 'Refunds',
    },
    footerLinks: {
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      refund: 'Cancellation & Refunds',
    },
    profileCardTitle: 'Legal & Privacy',
    profileCardSubtitle: 'GDPR Privacy Policy, Terms of Service & Refunds',
    docs: {
      privacy: {
        heading: 'Privacy Policy (GDPR & Global Standards)',
        intro:
          'VertiCam respects your privacy and processes personal data in compliance with the EU General Data Protection Regulation (GDPR — Regulation (EU) 2016/679) and applicable international privacy laws.',
        sections: [
          {
            title: '1. Information We Collect',
            body: 'We collect only the information required to personalize your vertical jump program: name, account email, age, height, weight, sport position, jump goals, and evaluation/workout history. We also read browser language and approximate IP country solely to display accurate local currency pricing.',
          },
          {
            title: '2. Camera & Jump Analysis',
            body: 'Jump measurement with the camera runs on your own device: your images are not sent anywhere to calculate flight time and height. Only if you turn on “Help improve the AI” in your Profile do we keep small anonymous crops of the foot area (no face) from jumps you confirmed, to train automatic detection (see the section on providers). We never sell your videos or images.',
          },
          {
            title: '3. Secure Payments (Stripe)',
            body: 'All payments (card, Apple Pay and Google Pay) are processed securely by Stripe (PCI-DSS Level 1 certified). VertiCam never stores your full payment card number or security code.',
          },
          {
            title: '4. Cookies & Local Storage',
            body: 'We use local browser storage to keep you signed in, remember your language and preserve your training progress. Marketing cookies are used only with your permission (see the section on providers).',
          },
          {
            title: '5. Your Data Rights',
            body: 'You may request access, correction, data portability, or permanent deletion of your account and personal data at any time, and withdraw consent, by emailing appverticam@gmail.com. If you are in the EU, you may also lodge a complaint with your data protection authority.',
          },
          {
            title: '6. Data Controller',
            body: 'The data controller is Felipe Martins (VertiCam), Jundiaí/SP, Brazil. Contact: appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Terms of Service',
        intro:
          'By accessing or subscribing to VertiCam, you agree to these Terms of Service governing your use of the web and mobile application.',
        sections: [
          {
            title: '1. Scope of Service',
            body: 'VertiCam provides computer-vision vertical jump assessment and adaptive digital athletic training programs designed to improve jumping power.',
          },
          {
            title: '2. Subscription & Auto-Renewal',
            body: 'Paid subscriptions (1, 3, or 6 months) automatically renew at the end of each billing cycle at the rate disclosed at checkout unless cancelled prior to the renewal date.',
          },
          {
            title: '3. Health & Fitness Disclaimer',
            body: 'VertiCam is an athletic training and educational tool and does not provide medical advice. Consult a qualified physician before beginning high-intensity jump training, especially if you have prior injuries.',
          },
          {
            title: '4. Intellectual Property',
            body: 'All software, training plans, visuals, and content within VertiCam are protected by copyright and licensed strictly for personal, non-commercial use.',
          },
        ],
      },
      refund: {
        heading: 'Cancellation & Refund Policy',
        intro:
          'Clear, fair subscription management with zero hidden lock-ins.',
        sections: [
          {
            title: '1. Cancel Anytime',
            body: 'You may cancel auto-renewal at any time before your next billing date with no penalty. Access continues through the end of the current paid period.',
          },
          {
            title: '2. Consumer Withdrawal & Guarantee',
            body: 'You have 7 days from your first payment to ask for a 100% refund, for any reason. If you live in the European Union, this period is 14 days (EU consumer right of withdrawal). Just email appverticam@gmail.com and we refund you and cancel the subscription.',
          },
          {
            title: '3. How to Request Cancellation or Refund',
            body: 'Email appverticam@gmail.com with the email address used at checkout. Our team responds within 24 business hours.',
          },
        ],
      },
    },
  },

  es: {
    backToApp: 'Volver a VertiCam',
    lastUpdated: 'Última actualización: Diciembre de 2026',
    contactLabel: 'Contacto de Privacidad (RGPD) y Soporte:',
    tabs: {
      privacy: 'Privacidad',
      terms: 'Términos',
      refund: 'Reembolsos',
    },
    footerLinks: {
      privacy: 'Política de Privacidad',
      terms: 'Términos de Uso',
      refund: 'Cancelación y Reembolsos',
    },
    profileCardTitle: 'Legal y Privacidad',
    profileCardSubtitle: 'Privacidad RGPD, Términos de Uso y Reembolsos',
    docs: {
      privacy: {
        heading: 'Política de Privacidad (RGPD — Reg. UE 2016/679)',
        intro:
          'VertiCam protege tus datos personales de acuerdo con el Reglamento General de Protección de Datos de la Unión Europea (RGPD) y la normativa vigente.',
        sections: [
          {
            title: '1. Datos que Recopilamos',
            body: 'Recopilamos únicamente los datos necesarios para personalizar tu plan de salto vertical: correo electrónico, edad, altura, peso, posición, objetivos e historial de saltos y entrenamientos, además del idioma y país aproximado por IP para mostrar la moneda local.',
          },
          {
            title: '2. Cámara y Análisis del Salto',
            body: 'El análisis del salto con la cámara se ejecuta principalmente en tu dispositivo. Para medir el salto, las imágenes no se envían a ningún lugar. Nunca vendemos tus vídeos ni tus imágenes.',
          },
          {
            title: '3. Pagos Seguros (Stripe)',
            body: 'Todos los pagos se procesan de forma cifrada a través de Stripe (PCI-DSS Nivel 1). VertiCam nunca almacena los datos completos de tu tarjeta.',
          },
          {
            title: '4. Cookies y Almacenamiento Local',
            body: 'Utilizamos almacenamiento local para mantener tu sesión activa, guardar el idioma elegido y conservar el progreso del entrenamiento.',
          },
          {
            title: '5. Tus Derechos',
            body: 'Puedes solicitar acceso, rectificación, portabilidad o eliminación total de tus datos en cualquier momento escribiendo a appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Términos y Condiciones de Uso',
        intro:
          'Al utilizar o suscribirte a VertiCam, aceptas estos Términos y Condiciones del servicio.',
        sections: [
          {
            title: '1. Servicio',
            body: 'VertiCam ofrece evaluación del salto vertical y programas digitales adaptativos de entrenamiento físico.',
          },
          {
            title: '2. Suscripción y Renovación Automática',
            body: 'Los planes de 1, 3 o 6 meses se renuevan automáticamente al finalizar cada periodo salvo cancelación previa a la fecha de renovación.',
          },
          {
            title: '3. Aviso de Salud',
            body: 'VertiCam tiene fines deportivos y educativos y no sustituye consejo médico. Consulta a un profesional antes de iniciar entrenamientos exigentes.',
          },
        ],
      },
      refund: {
        heading: 'Política de Cancelación y Reembolso',
        intro: 'Control total y transparente sobre tu suscripción VertiCam.',
        sections: [
          {
            title: '1. Cancela Cuando Quieras',
            body: 'Puedes cancelar la renovación automática en cualquier momento sin penalizaciones antes del próximo cobro.',
          },
          {
            title: '2. Derecho de Desistimiento (14 días UE)',
            body: 'Respetamos el derecho legal de desistimiento de 14 días en la UE y atendemos solicitudes rápidamente en appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  fr: {
    backToApp: 'Retour à VertiCam',
    lastUpdated: 'Dernière mise à jour : Décembre 2026',
    contactLabel: 'Contact Protection des Données (RGPD) & Support :',
    tabs: {
      privacy: 'Confidentialité',
      terms: 'Conditions',
      refund: 'Remboursement',
    },
    footerLinks: {
      privacy: 'Politique de Confidentialité',
      terms: 'Conditions d’Utilisation',
      refund: 'Annulation & Remboursement',
    },
    profileCardTitle: 'Légal & Confidentialité',
    profileCardSubtitle: 'RGPD, Conditions d’Utilisation et Annulation',
    docs: {
      privacy: {
        heading: 'Politique de Confidentialité (RGPD — Règl. UE 2016/679)',
        intro:
          'VertiCam protège vos données personnelles conformément au Règlement Général sur la Protection des Données (RGPD).',
        sections: [
          {
            title: '1. Données Collectées',
            body: 'Nous collectons uniquement les données nécessaires à la personnalisation de votre programme de détente verticale : e-mail, âge, taille, poids, poste, objectifs et historique d’entraînement, ainsi que le pays approximatif via IP pour afficher la devise locale.',
          },
          {
            title: '2. Caméra et Analyse du Saut',
            body: 'L’analyse vidéo de votre saut s’effectue principalement sur votre appareil. Pour mesurer le saut, les images ne sont envoyées nulle part. Vos vidéos ne sont jamais vendues.',
          },
          {
            title: '3. Paiements Sécurisés (Stripe)',
            body: 'Les paiements sont traités par Stripe (certifié PCI-DSS Niveau 1). VertiCam ne stocke jamais vos numéros de carte bancaire.',
          },
          {
            title: '4. Vos Droits RGPD',
            body: 'Vous pouvez demander l’accès, la rectification, la portabilité ou la suppression de vos données à tout moment via appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Conditions Générales d’Utilisation',
        intro: 'En utilisant ou en vous abonnant à VertiCam, vous acceptez les présentes conditions.',
        sections: [
          {
            title: '1. Service & Abonnement',
            body: 'VertiCam propose une évaluation du saut vertical et un programme d’entraînement adaptatif. Les abonnements (1, 3 ou 6 mois) se renouvellent automatiquement sauf résiliation avant l’échéance.',
          },
          {
            title: '2. Avertissement Santé',
            body: 'VertiCam est un outil d’entraînement sportif et ne remplace pas un avis médical. Consultez un médecin en cas de doute ou de blessure.',
          },
        ],
      },
      refund: {
        heading: 'Politique d’Annulation et de Remboursement',
        intro: 'Gestion simple et transparente de votre abonnement.',
        sections: [
          {
            title: '1. Résiliation à Tout Moment & Droit de Rétractation (14 jours UE)',
            body: 'Vous pouvez annuler le renouvellement automatique à tout moment sans frais. Conformément au droit européen, nous respectons le délai légal de rétractation de 14 jours. Contact : appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  de: {
    backToApp: 'Zurück zu VertiCam',
    lastUpdated: 'Stand: Dezember 2026',
    contactLabel: 'Datenschutz (DSGVO) & Support:',
    tabs: {
      privacy: 'Datenschutz',
      terms: 'AGB',
      refund: 'Widerruf',
    },
    footerLinks: {
      privacy: 'Datenschutzerklärung',
      terms: 'Nutzungsbedingungen',
      refund: 'Kündigung & Widerruf',
    },
    profileCardTitle: 'Rechtliches & Datenschutz',
    profileCardSubtitle: 'DSGVO, Nutzungsbedingungen und Widerrufsrecht',
    docs: {
      privacy: {
        heading: 'Datenschutzerklärung (DSGVO — VO (EU) 2016/679)',
        intro:
          'VertiCam schützt Ihre personenbezogenen Daten gemäß der Datenschutz-Grundverordnung (DSGVO).',
        sections: [
          {
            title: '1. Erhobene Daten',
            body: 'Wir verarbeiten nur die Daten, die für Ihren Sprungkraft-Trainingsplan erforderlich sind: E-Mail, Alter, Größe, Gewicht, Position, Ziele und Trainingsverlauf sowie das ungefähre IP-Land zur Anzeige der lokalen Währung.',
          },
          {
            title: '2. Kamera & Sprunganalyse',
            body: 'Die Sprunganalyse per Kamera erfolgt überwiegend lokal auf Ihrem Gerät. Zur Sprungmessung werden die Bilder nirgendwohin übertragen. Kameravideos werden niemals verkauft.',
          },
          {
            title: '3. Sichere Zahlungen (Stripe)',
            body: 'Alle Zahlungen werden verschlüsselt über Stripe (PCI-DSS Level 1) abgewickelt. VertiCam speichert keine vollständigen Kartendaten.',
          },
          {
            title: '4. Ihre DSGVO-Rechte',
            body: 'Sie haben jederzeit das Recht auf Auskunft, Berichtigung, Datenübertragbarkeit und Löschung Ihrer Daten über appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Allgemeine Nutzungsbedingungen',
        intro: 'Mit der Nutzung oder Buchung von VertiCam akzeptieren Sie diese Bedingungen.',
        sections: [
          {
            title: '1. Abonnement & Verlängerung',
            body: 'Abos (1, 3 oder 6 Monate) verlängern sich automatisch, sofern sie nicht vor dem nächsten Abrechnungsdatum gekündigt werden.',
          },
          {
            title: '2. Gesundheitshinweis',
            body: 'VertiCam dient dem sportlichen Training und ersetzt keine ärztliche Beratung.',
          },
        ],
      },
      refund: {
        heading: 'Kündigungs- & Widerrufsbelehrung',
        intro: 'Transparente Kündigung ohne versteckte Bindung.',
        sections: [
          {
            title: '1. Jederzeit kündbar & 14 Tage EU-Widerrufsrecht',
            body: 'Sie können die automatische Verlängerung jederzeit vor dem nächsten Abrechnungszeitraum kündigen. Es gilt das gesetzliche 14-tägige EU-Widerrufsrecht. Kontakt: appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  pl: {
    backToApp: 'Powrót do VertiCam',
    lastUpdated: 'Ostatnia aktualizacja: Grudzień 2026',
    contactLabel: 'Kontakt RODO i Wsparcie:',
    tabs: {
      privacy: 'Prywatność',
      terms: 'Regulamin',
      refund: 'Zwroty',
    },
    footerLinks: {
      privacy: 'Polityka Prywatności',
      terms: 'Regulamin',
      refund: 'Anulowanie i Zwroty',
    },
    profileCardTitle: 'Prawne i Prywatność',
    profileCardSubtitle: 'RODO, Regulamin i Polityka Anulowania',
    docs: {
      privacy: {
        heading: 'Polityka Prywatności (RODO — Rozp. UE 2016/679)',
        intro: 'VertiCam chroni Twoje dane osobowe zgodnie z rozporządzeniem RODO.',
        sections: [
          {
            title: '1. Zakres Danych i Kamera',
            body: 'Przetwarzamy wyłącznie dane potrzebne do personalizacji planu wyskoku (e-mail, parametry fizyczne, wyniki treningów). Analiza kamery działa w całości na urządzeniu; obrazy nie są nigdzie przesyłane w celu pomiaru skoku. Nigdy nie sprzedajemy Twoich nagrań.',
          },
          {
            title: '2. Płatności Stripe i Twoje Prawa',
            body: 'Płatności obsługuje Stripe (PCI-DSS Poziom 1). Możesz w każdej chwili zażądać dostępu lub usunięcia danych pod adresem appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Regulamin Usługi',
        intro: 'Korzystając z VertiCam, akceptujesz niniejszy regulamin.',
        sections: [
          {
            title: '1. Subskrypcja i Zdrowie',
            body: 'Plany (1, 3 lub 6 miesięcy) odnawiają się automatycznie do momentu anulowania. Aplikacja ma charakter treningowy i nie zastępuje porady lekarskiej.',
          },
        ],
      },
      refund: {
        heading: 'Polityka Anulowania i Zwrotów',
        intro: 'Pełna kontrola nad subskrypcją.',
        sections: [
          {
            title: '1. Anulowanie w Dowolnym Momencie (14 dni UE)',
            body: 'Możesz anulować subskrypcję w dowolnym momencie przed kolejnym okresem rozliczeniowym. Szanujemy 14-dniowe prawo odstąpienia UE. Kontakt: appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  tr: {
    backToApp: 'VertiCam’e Dön',
    lastUpdated: 'Son güncelleme: Aralık 2026',
    contactLabel: 'Gizlilik ve Destek İletişim:',
    tabs: {
      privacy: 'Gizlilik',
      terms: 'Koşullar',
      refund: 'İptal & İade',
    },
    footerLinks: {
      privacy: 'Gizlilik Politikası',
      terms: 'Kullanım Koşulları',
      refund: 'İptal ve İade',
    },
    profileCardTitle: 'Yasal & Gizlilik',
    profileCardSubtitle: 'Gizlilik Politikası, Koşullar ve İptal',
    docs: {
      privacy: {
        heading: 'Gizlilik Politikası (KVKK & GDPR)',
        intro: 'VertiCam, kişisel verilerinizi KVKK ve AB GDPR standartlarına uygun şekilde korur.',
        sections: [
          {
            title: '1. Toplanan Veriler ve Kamera',
            body: 'Yalnızca sıçrama programınızı kişiselleştirmek için gerekli bilgileri (e-posta, fiziksel ölçümler, antrenman geçmişi) işliyoruz. Kamera analizi tamamen cihazınızda çalışır; sıçramayı ölçmek için görüntüler hiçbir yere gönderilmez. Videolarınızı asla satmayız.',
          },
          {
            title: '2. Güvenli Ödemeler (Stripe) ve Haklarınız',
            body: 'Ödemeler Stripe (PCI-DSS Seviye 1) üzerinden şifreli olarak işlenir. Verilerinizin silinmesini istediğiniz zaman appverticam@gmail.com adresinden talep edebilirsiniz.',
          },
        ],
      },
      terms: {
        heading: 'Kullanım Koşulları',
        intro: 'VertiCam’i kullanarak bu kullanım koşullarını kabul etmiş olursunuz.',
        sections: [
          {
            title: '1. Abonelik ve Sağlık Uyarısı',
            body: 'Abonelikler (1, 3 veya 6 ay) iptal edilmedikçe dönem sonunda yenilenir. Uygulama sportif eğitim amaçlıdır, tıbbi tavsiye yerine geçmez.',
          },
        ],
      },
      refund: {
        heading: 'İptal ve İade Politikası',
        intro: 'Aboneliğiniz üzerinde tam kontrol.',
        sections: [
          {
            title: '1. İstediğiniz Zaman İptal Edin',
            body: 'Bir sonraki fatura tarihinden önce istediğiniz zaman cezasız iptal edebilirsiniz. Destek ve iade talepleri için: appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  ru: {
    backToApp: 'Вернуться в VertiCam',
    lastUpdated: 'Последнее обновление: Декабрь 2026',
    contactLabel: 'Поддержка и защита данных (GDPR):',
    tabs: {
      privacy: 'Конфиденциальность',
      terms: 'Условия',
      refund: 'Возврат',
    },
    footerLinks: {
      privacy: 'Политика конфиденциальности',
      terms: 'Условия использования',
      refund: 'Отмена и возврат',
    },
    profileCardTitle: 'Правовая информация',
    profileCardSubtitle: 'Конфиденциальность, Условия и Отмена подписки',
    docs: {
      privacy: {
        heading: 'Политика конфиденциальности (GDPR)',
        intro: 'VertiCam защищает ваши персональные данные в соответствии с международными стандартами и GDPR.',
        sections: [
          {
            title: '1. Сбор данных и работа камеры',
            body: 'Мы собираем только данные, необходимые для персонализации программы прыжка (e-mail, параметры тела, история тренировок). Анализ прыжка с камеры полностью выполняется на устройстве; изображения никуда не передаются для измерения прыжка. Мы никогда не продаём ваши видео.',
          },
          {
            title: '2. Безопасные платежи (Stripe) и ваши права',
            body: 'Оплата обрабатывается через Stripe (PCI-DSS Level 1). Вы можете запросить доступ или удаление своих данных в любое время по адресу appverticam@gmail.com.',
          },
        ],
      },
      terms: {
        heading: 'Условия использования',
        intro: 'Используя VertiCam, вы соглашаетесь с настоящими условиями.',
        sections: [
          {
            title: '1. Подписка и здоровье',
            body: 'Подписка (1, 3 или 6 месяцев) продлевается автоматически до отмены. Приложение предназначено для спортивных тренировок и не заменяет консультацию врача.',
          },
        ],
      },
      refund: {
        heading: 'Политика отмены и возврата',
        intro: 'Прозрачное управление подпиской без скрытых условий.',
        sections: [
          {
            title: '1. Отмена в любой момент',
            body: 'Вы можете отменить автопродление в любое время до следующей даты списания. По вопросам отмены и возврата пишите на appverticam@gmail.com.',
          },
        ],
      },
    },
  },

  ja: {
    backToApp: 'VertiCamに戻る',
    lastUpdated: '最終更新日：2026年12月',
    contactLabel: 'プライバシー・サポート窓口：',
    tabs: {
      privacy: 'プライバシー',
      terms: '利用規約',
      refund: '解約・返金',
    },
    footerLinks: {
      privacy: 'プライバシーポリシー',
      terms: '利用規約',
      refund: '解約・返金ポリシー',
    },
    profileCardTitle: '法的情報・プライバシー',
    profileCardSubtitle: 'プライバシーポリシー・利用規約・解約案内',
    docs: {
      privacy: {
        heading: 'プライバシーポリシー（GDPR準拠）',
        intro: 'VertiCamはお客様の個人情報を適切に保護し、GDPRおよび関連法令を遵守します。',
        sections: [
          {
            title: '1. 収集する情報とカメラ解析',
            body: 'トレーニング計画の最適化に必要な最小限の情報（メールアドレス、体格データ、ジャンプ履歴）のみを収集します。カメラによるジャンプ解析は主に端末内で処理されます。ジャンプの計測のために画像が外部へ送信されることはありません。動画や画像を販売することはありません。',
          },
          {
            title: '2. 安全な決済（Stripe）とお客様の権利',
            body: '決済はStripe（PCI-DSS準拠）で暗号化処理されます。データの開示・削除はいつでも appverticam@gmail.com までご依頼いただけます。',
          },
        ],
      },
      terms: {
        heading: '利用規約',
        intro: 'VertiCamのご利用をもって本規約に同意したものとみなします。',
        sections: [
          {
            title: '1. サブスクリプションと健康上の注意',
            body: '有料プラン（1・3・6ヶ月）は次回更新日前に解約されない限り自動更新されます。本アプリは運動指導を目的としており、医療行為ではありません。',
          },
        ],
      },
      refund: {
        heading: '解約・返金ポリシー',
        intro: 'いつでも安心して管理できるサブスクリプション。',
        sections: [
          {
            title: '1. いつでも解約可能',
            body: '次回請求日前であればいつでも違約金なしで自動更新を停止できます。お問い合わせは appverticam@gmail.com までご連絡ください。',
          },
        ],
      },
    },
  },

  ko: {
    backToApp: 'VertiCam으로 돌아가기',
    lastUpdated: '최종 업데이트: 2026년 12월',
    contactLabel: '개인정보 보호 및 고객지원:',
    tabs: {
      privacy: '개인정보',
      terms: '이용약관',
      refund: '취소/환불',
    },
    footerLinks: {
      privacy: '개인정보 처리방침',
      terms: '이용약관',
      refund: '취소 및 환불 정책',
    },
    profileCardTitle: '법적 고지 및 개인정보',
    profileCardSubtitle: '개인정보 처리방침, 이용약관 및 구독 취소',
    docs: {
      privacy: {
        heading: '개인정보 처리방침 (GDPR 준수)',
        intro: 'VertiCam은 국제 개인정보 보호 기준 및 GDPR을 준수하여 회원님의 정보를 안전하게 보호합니다.',
        sections: [
          {
            title: '1. 수집 항목 및 카메라 분석',
            body: '맞춤형 점프 프로그램 제공에 필요한 최소한의 정보(이메일, 신체 측정치, 훈련 기록)만 수집합니다. 카메라 점프 분석은 주로 기기 내에서 처리됩니다. 점프 측정을 위해 이미지가 외부로 전송되지 않습니다. 영상이나 이미지를 판매하지 않습니다.',
          },
          {
            title: '2. 안전한 결제(Stripe) 및 이용자 권리',
            body: '모든 결제는 Stripe(PCI-DSS 레벨 1)를 통해 암호화 처리됩니다. 언제든지 appverticam@gmail.com 으로 데이터 열람 또는 삭제를 요청할 수 있습니다.',
          },
        ],
      },
      terms: {
        heading: '이용약관',
        intro: 'VertiCam 이용 시 본 약관에 동의하는 것으로 간주됩니다.',
        sections: [
          {
            title: '1. 구독 및 건강 안내',
            body: '유료 플랜(1, 3, 6개월)은 다음 결제일 전 취소하지 않으면 자동 갱신됩니다. 본 앱은 스포츠 트레이닝 목적이며 의학적 진단을 대체하지 않습니다.',
          },
        ],
      },
      refund: {
        heading: '취소 및 환불 정책',
        intro: '숨겨진 약정 없이 투명하게 관리되는 구독.',
        sections: [
          {
            title: '1. 언제든지 취소 가능',
            body: '다음 결제일 전 언제든지 위약금 없이 자동 갱신을 취소할 수 있습니다. 문의: appverticam@gmail.com.',
          },
        ],
      },
    },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Seção adicional da Política de Privacidade (fornecedores, cookies de marketing
// com consentimento e opção de melhoria da IA). Inserida antes da seção de direitos
// e com a numeração refeita automaticamente em getLegalCopy.
// ─────────────────────────────────────────────────────────────────────────────
const PRIVACY_PROCESSORS_SECTION: Record<SupportedLanguage, LegalSection> = {
  pt: {
    title: 'Fornecedores, Cookies de Marketing e Melhoria da IA',
    body: 'Contamos com fornecedores que tratam dados em nosso nome: Supabase (conta e dados de treino), Stripe (pagamentos) e Vercel (hospedagem do site). O Meta Pixel e a API de Conversões da Meta, usados para medir nossos anúncios, só são ativados se você aceitar os cookies de marketing no aviso exibido ao abrir o site; você pode mudar essa escolha a qualquer momento no seu Perfil. Se você ativar no Perfil a opção “Ajudar a melhorar a IA”, guardamos recortes anônimos dos pés (sem rosto e sem vínculo com a sua conta) para treinar o detector de salto. Essa opção vem desligada e pode ser desativada quando quiser.',
  },
  it: {
    title: 'Fornitori, Cookie di Marketing e Miglioramento dell’IA',
    body: 'Ci avvaliamo di fornitori che trattano dati per nostro conto: Supabase (account e dati di allenamento), Stripe (pagamenti) e Vercel (hosting del sito). Il Meta Pixel e l’API Conversioni di Meta, utilizzati per misurare le nostre campagne pubblicitarie, vengono attivati solo se accetti i cookie di marketing nell’avviso mostrato all’apertura del sito; puoi modificare la tua scelta in qualsiasi momento dal tuo Profilo. Se attivi nel Profilo l’opzione “Aiuta a migliorare l’IA”, conserviamo ritagli anonimi dei piedi (senza volto e non collegati al tuo account) per addestrare il rilevatore del salto. L’opzione è disattivata per impostazione predefinita e puoi revocarla in qualsiasi momento.',
  },
  en: {
    title: 'Service Providers, Marketing Cookies & AI Improvement',
    body: 'We rely on providers that process data on our behalf: Supabase (account and training data), Stripe (payments) and Vercel (website hosting). The Meta Pixel and Meta Conversions API, used to measure our ads, are only enabled if you accept marketing cookies in the notice shown when you open the site; you can change this choice at any time in your Profile. If you turn on “Help improve the AI” in your Profile, we keep anonymous foot crops (no face, not linked to your account) to train the jump detector. This option is off by default and can be turned off whenever you like.',
  },
  es: {
    title: 'Proveedores, Cookies de Marketing y Mejora de la IA',
    body: 'Contamos con proveedores que tratan datos en nuestro nombre: Supabase (cuenta y datos de entrenamiento), Stripe (pagos) y Vercel (alojamiento del sitio). El Meta Pixel y la API de Conversiones de Meta, que usamos para medir nuestros anuncios, solo se activan si aceptas las cookies de marketing en el aviso que aparece al abrir el sitio; puedes cambiar tu elección en cualquier momento desde tu Perfil. Si activas en el Perfil la opción «Ayudar a mejorar la IA», guardamos recortes anónimos de los pies (sin rostro y sin vínculo con tu cuenta) para entrenar el detector de salto. Esta opción viene desactivada y puedes desactivarla cuando quieras.',
  },
  fr: {
    title: 'Prestataires, Cookies Marketing et Amélioration de l’IA',
    body: 'Nous faisons appel à des prestataires qui traitent des données pour notre compte : Supabase (compte et données d’entraînement), Stripe (paiements) et Vercel (hébergement du site). Le Meta Pixel et l’API Conversions de Meta, utilisés pour mesurer nos publicités, ne sont activés que si vous acceptez les cookies marketing dans le bandeau affiché à l’ouverture du site ; vous pouvez modifier ce choix à tout moment depuis votre Profil. Si vous activez dans votre Profil l’option « Aider à améliorer l’IA », nous conservons des extraits anonymes des pieds (sans visage et non liés à votre compte) pour entraîner le détecteur de saut. Cette option est désactivée par défaut et peut être désactivée à tout moment.',
  },
  de: {
    title: 'Dienstleister, Marketing-Cookies & KI-Verbesserung',
    body: 'Wir nutzen Dienstleister, die Daten in unserem Auftrag verarbeiten: Supabase (Konto und Trainingsdaten), Stripe (Zahlungen) und Vercel (Website-Hosting). Das Meta Pixel und die Meta Conversions API, mit denen wir unsere Werbung messen, werden nur aktiviert, wenn Sie Marketing-Cookies im Hinweis beim Öffnen der Website zustimmen; Sie können Ihre Wahl jederzeit in Ihrem Profil ändern. Wenn Sie im Profil die Option „KI verbessern helfen“ aktivieren, speichern wir anonyme Fußausschnitte (ohne Gesicht und ohne Bezug zu Ihrem Konto), um den Sprungdetektor zu trainieren. Diese Option ist standardmäßig deaktiviert und kann jederzeit ausgeschaltet werden.',
  },
  pl: {
    title: 'Dostawcy, Pliki Cookie Marketingowe i Ulepszanie AI',
    body: 'Korzystamy z dostawców przetwarzających dane w naszym imieniu: Supabase (konto i dane treningowe), Stripe (płatności) oraz Vercel (hosting strony). Meta Pixel i API konwersji Meta, służące do pomiaru naszych reklam, są włączane wyłącznie po zaakceptowaniu marketingowych plików cookie w komunikacie wyświetlanym po otwarciu strony; swój wybór możesz zmienić w dowolnym momencie w Profilu. Jeśli włączysz w Profilu opcję „Pomóż ulepszać AI”, przechowujemy anonimowe wycinki obrazu stóp (bez twarzy i bez powiązania z Twoim kontem) do trenowania detektora skoku. Opcja jest domyślnie wyłączona i możesz ją wyłączyć w każdej chwili.',
  },
  tr: {
    title: 'Hizmet Sağlayıcılar, Pazarlama Çerezleri ve Yapay Zekâ Geliştirme',
    body: 'Verileri bizim adımıza işleyen hizmet sağlayıcılarla çalışıyoruz: Supabase (hesap ve antrenman verileri), Stripe (ödemeler) ve Vercel (site barındırma). Reklamlarımızı ölçmek için kullanılan Meta Pikseli ve Meta Dönüşüm API’si, yalnızca siteyi açtığınızda gösterilen bildirimde pazarlama çerezlerini kabul ederseniz etkinleşir; bu tercihinizi Profilinizden istediğiniz zaman değiştirebilirsiniz. Profilinizde “Yapay zekâyı geliştirmeye yardım et” seçeneğini açarsanız, sıçrama dedektörünü eğitmek için anonim ayak kesitlerini (yüz olmadan ve hesabınızla ilişkilendirilmeden) saklarız. Bu seçenek varsayılan olarak kapalıdır ve dilediğiniz zaman kapatılabilir.',
  },
  ru: {
    title: 'Поставщики услуг, маркетинговые cookie и улучшение ИИ',
    body: 'Мы привлекаем поставщиков, которые обрабатывают данные по нашему поручению: Supabase (аккаунт и данные тренировок), Stripe (платежи) и Vercel (хостинг сайта). Meta Pixel и Meta Conversions API, с помощью которых мы оцениваем эффективность рекламы, включаются только если вы примете маркетинговые cookie в уведомлении при открытии сайта; изменить выбор можно в любой момент в Профиле. Если вы включите в Профиле опцию «Помочь улучшить ИИ», мы сохраняем анонимные фрагменты изображения стоп (без лица и без привязки к вашему аккаунту) для обучения детектора прыжка. По умолчанию опция выключена, и её можно отключить в любой момент.',
  },
  ja: {
    title: '委託先、マーケティングCookie、AIの改善',
    body: '当社は、当社に代わってデータを処理する委託先を利用しています：Supabase（アカウントとトレーニングデータ）、Stripe（決済）、Vercel（サイトのホスティング）。広告効果の測定に使うMetaピクセルおよびMetaコンバージョンAPIは、サイトを開いた際に表示される通知でマーケティングCookieに同意した場合にのみ有効になります。この選択はプロフィールからいつでも変更できます。プロフィールで「AIの改善に協力する」をオンにした場合に限り、ジャンプ検出器の学習のため、匿名の足元切り抜き画像（顔を含まず、アカウントとは紐づけません）を保存します。このオプションは初期設定でオフになっており、いつでもオフにできます。',
  },
  ko: {
    title: '수탁업체, 마케팅 쿠키 및 AI 개선',
    body: '당사는 당사를 대신하여 데이터를 처리하는 수탁업체를 이용합니다: Supabase(계정 및 훈련 데이터), Stripe(결제), Vercel(사이트 호스팅). 광고 성과 측정에 사용하는 Meta 픽셀과 Meta 전환 API는 사이트를 열 때 표시되는 안내에서 마케팅 쿠키에 동의한 경우에만 활성화됩니다. 이 선택은 프로필에서 언제든지 변경할 수 있습니다. 프로필에서 ‘AI 개선에 참여하기’를 켠 경우에만 점프 감지기 학습을 위해 익명의 발 부분 이미지 조각(얼굴 제외, 계정과 연결되지 않음)을 보관합니다. 이 옵션은 기본적으로 꺼져 있으며 언제든지 끌 수 있습니다.',
  },
};

function withProcessorsSection(dict: LegalDictionary, language: SupportedLanguage): LegalDictionary {
  const extra = PRIVACY_PROCESSORS_SECTION[language] || PRIVACY_PROCESSORS_SECTION.en;
  const original = dict.docs.privacy.sections;
  // Insere antes da seção de direitos (5ª) e renumera "N. Título"
  const merged = [...original.slice(0, 4), extra, ...original.slice(4)].map((sec, idx) => ({
    ...sec,
    title: `${idx + 1}. ${sec.title.replace(/^\d+\.\s*/, '')}`,
  }));
  return {
    ...dict,
    docs: {
      ...dict.docs,
      privacy: { ...dict.docs.privacy, sections: merged },
    },
  };
}

const TERMS_CANCEL_SECTION: Record<string, LegalSection> = {
  pt: { title: "Cancelamento e Reembolso", body: "Você pode cancelar a renovação a qualquer momento pelo próprio app, em Perfil → Gerenciar plano, sem multa. O acesso continua até o fim do período já pago. Garantia: nos primeiros 7 dias após o primeiro pagamento (14 dias na União Europeia), devolvemos 100% do valor, por qualquer motivo — é só pedir pelo app (em Perfil → Gerenciar plano, depois de cancelar aparece a opção de reembolso) ou pelo e-mail appverticam@gmail.com." },
  it: { title: "Disdetta e Rimborso", body: "Puoi disdire il rinnovo in qualsiasi momento direttamente nell’app, in Profilo → Gestisci piano, senza penali. L’accesso resta attivo fino alla fine del periodo già pagato. Garanzia: entro 14 giorni dal primo pagamento ti rimborsiamo il 100%, per qualsiasi motivo (diritto di recesso UE) — basta richiederlo nell’app (Profilo → Gestisci piano: dopo la disdetta compare l’opzione di rimborso) o scrivere a appverticam@gmail.com." },
  en: { title: "Cancellation and Refunds", body: "You can cancel renewal at any time in the app, under Profile → Manage plan, with no fees. Access continues until the end of the period already paid. Guarantee: within 7 days of your first payment (14 days in the European Union), we refund 100%, for any reason — just request it in the app (Profile → Manage plan: after canceling you’ll see the refund option) or email appverticam@gmail.com." },
  es: { title: "Cancelación y Reembolso", body: "Puedes cancelar la renovación en cualquier momento desde la app, en Perfil → Gestionar plan, sin penalización. El acceso sigue activo hasta el final del periodo ya pagado. Garantía: dentro de los 7 días posteriores al primer pago (14 días en la Unión Europea) te devolvemos el 100%, por cualquier motivo; solo pídelo en la app (Perfil → Gestionar plan: tras cancelar aparece la opción de reembolso) o escribe a appverticam@gmail.com." },
  fr: { title: "Résiliation et Remboursement", body: "Vous pouvez résilier le renouvellement à tout moment dans l’app, dans Profil → Gérer l’abonnement, sans frais. L’accès reste actif jusqu’à la fin de la période déjà payée. Garantie : dans les 14 jours suivant le premier paiement (droit de rétractation UE), nous remboursons 100 %, pour toute raison — écrivez à appverticam@gmail.com avec l’e-mail utilisé lors de l’achat." },
  de: { title: "Kündigung und Erstattung", body: "Du kannst die Verlängerung jederzeit in der App unter Profil → Abo verwalten kündigen, ohne Gebühren. Der Zugang bleibt bis zum Ende des bereits bezahlten Zeitraums aktiv. Garantie: Innerhalb von 14 Tagen nach der ersten Zahlung (EU-Widerrufsrecht) erstatten wir 100 %, aus jedem Grund – schreib an appverticam@gmail.com mit der beim Kauf verwendeten E-Mail." },
  pl: { title: "Rezygnacja i Zwrot", body: "Możesz w każdej chwili zrezygnować z odnowienia w aplikacji, w Profil → Zarządzaj planem, bez opłat. Dostęp trwa do końca opłaconego okresu. Gwarancja: w ciągu 14 dni od pierwszej płatności (prawo odstąpienia w UE) zwracamy 100%, z dowolnego powodu — napisz na appverticam@gmail.com, podając e-mail użyty przy zakupie." },
  tr: { title: "İptal ve İade", body: "Yenilemeyi istediğin zaman uygulamada Profil → Planı yönet bölümünden ücretsiz iptal edebilirsin. Erişim, ödenmiş dönemin sonuna kadar devam eder. Garanti: ilk ödemeden sonraki 7 gün içinde (Avrupa Birliği’nde 14 gün) herhangi bir nedenle %100 iade ederiz — satın alımda kullandığın e-posta ile appverticam@gmail.com adresine yaz." },
  ru: { title: "Отмена и возврат", body: "Отменить продление можно в любой момент в приложении: Профиль → Управление планом, без штрафов. Доступ сохраняется до конца уже оплаченного периода. Гарантия: в течение 7 дней после первого платежа (14 дней в Евросоюзе) мы вернём 100% по любой причине — напишите на appverticam@gmail.com, указав e-mail, использованный при покупке." },
  ja: { title: "解約と返金", body: "自動更新はアプリの「プロフィール → プランを管理」からいつでも無料で解約できます。支払い済みの期間が終わるまで利用できます。保証：初回のお支払いから7日以内（EUでは14日以内）であれば、理由を問わず全額返金します。購入時のメールアドレスを添えて appverticam@gmail.com までご連絡ください。" },
  ko: { title: "해지 및 환불", body: "앱의 프로필 → 플랜 관리에서 언제든지 위약금 없이 자동 갱신을 해지할 수 있습니다. 이미 결제한 기간이 끝날 때까지 이용할 수 있습니다. 보장: 첫 결제 후 7일 이내(EU는 14일 이내)라면 이유와 관계없이 100% 환불해 드립니다. 구매 시 사용한 이메일과 함께 appverticam@gmail.com으로 문의해 주세요." },
};

// Cancelamento e reembolso ficam nos Termos (a aba própria saiu). Cancelar é pelo app; reembolso, por e-mail.
function withTermsCancelSection(dict: LegalDictionary, language: SupportedLanguage): LegalDictionary {
  const extra = TERMS_CANCEL_SECTION[language] || TERMS_CANCEL_SECTION.en;
  const merged = [...dict.docs.terms.sections, extra].map((sec, idx) => ({
    ...sec,
    title: `${idx + 1}. ${sec.title.replace(/^\d+\.\s*/, '')}`,
  }));
  return { ...dict, docs: { ...dict.docs, terms: { ...dict.docs.terms, sections: merged } } };
}

export function getLegalCopy(language: SupportedLanguage): LegalDictionary {
  const dict = LEGAL_TRANSLATIONS[language] || LEGAL_TRANSLATIONS.en;
  const lang = LEGAL_TRANSLATIONS[language] ? language : 'en';
  return withTermsCancelSection(withProcessorsSection(dict, lang), lang);
}

export function detectLegalDocFromUrl(): LegalDocTab | null {
  if (typeof window === 'undefined') return null;
  const path = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
  if (
    path === '/privacy' ||
    path === '/privacy-policy' ||
    path === '/informativa-privacy' ||
    path === '/privacidade'
  ) {
    return 'privacy';
  }
  if (
    path === '/terms' ||
    path === '/terms-of-service' ||
    path === '/termini' ||
    path === '/termos'
  ) {
    return 'terms';
  }
  if (
    path === '/refund' ||
    path === '/refunds' ||
    path === '/rimborsi' ||
    path === '/reembolso' ||
    path === '/cancel'
  ) {
    return 'refund';
  }
  return null;
}
