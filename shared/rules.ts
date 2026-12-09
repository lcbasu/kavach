// The scam scripts that take people's savings repeat almost word for word, so the first line of
// defence is plain phrase rules: instant, free, explainable, and the same in the browser and on the server.
// Amazon Nova reads the last 90 seconds on top of these to catch reworded scripts (server/score.ts).
//
// Text is matched after normalize(): lower case, no punctuation, no nukta, chandrabindu as anusvara,
// so "फ़ोन", "फोन" and "फ़ोन।" all match "फोन". Write patterns in that normalized form.

export type Severity = 'red' | 'amber'
export const PATTERNS = ['digital_arrest', 'kyc_block', 'electricity_cutoff', 'relative_emergency', 'investment_task',
  'lottery_prize', 'courier_customs', 'sextortion_threat', 'loan_harassment', 'upi_refund', 'none'] as const
export type Pattern = (typeof PATTERNS)[number]

export interface Signal {
  id: string
  severity: Severity
  weight: number
  pattern: Pattern
  /** All groups must match somewhere in the window (AND); each group is alternatives (OR). */
  all: RegExp[]
  label: { en: string; hi: string }
}

const r = (s: string) => new RegExp(s, 'u')

export const SIGNALS: Signal[] = [
  {
    id: 'digital_arrest', severity: 'red', weight: 50, pattern: 'digital_arrest',
    all: [r('(डिजिटल|डिजीटल|digital) ?(अरेस्ट|अरेस्टेड|गिरफ्तार|गिरफ्तारी|arrest)')],
    label: { en: 'Says you are under "digital arrest"', hi: '"डिजिटल अरेस्ट" की बात' },
  },
  {
    id: 'isolation', severity: 'red', weight: 40, pattern: 'digital_arrest',
    all: [r(
      '(किसी|परिवार|घर|बच्चों|बेटे|बेटी|पत्नी)(को| में| वालों)? ?(भी )?(कुछ )?(मत|न|नहीं|ना) ?(बता|बोल|कह)' +
      '|(कॉल|काल|फोन|वीडियो) ?(को )?(मत|न|नहीं|ना) ?(काट|कट|डिस्कनेक्ट|बंद)' +
      '|(डिस्कनेक्ट|disconnect) ?(मत|न|नहीं)' +
      "|(do not|don'?t|dont) (tell|inform) (anyone|anybody|your family|family|your son|your children)" +
      "|(do not|don'?t|dont) (disconnect|cut|end) (the|this)? ?(call|video)" +
      '|(stay|remain) on (the )?(video )?call' +
      '|कैमरा (ऑन|चालू) (रखि|रखे|रखो)|कमरे से बाहर (मत|न|नहीं)',
    )],
    label: { en: 'Tells you to stay on the call and tell no one', hi: 'किसी को न बताने, कॉल न काटने को कहा' },
  },
  {
    id: 'authority', severity: 'amber', weight: 30, pattern: 'digital_arrest',
    all: [r(
      '(क्राइम ब्रांच|क्राइम ब्रांच|सीबीआई|cbi|नारकोटिक्स|एनसीबी|ncb|कस्टम्स?|customs|साइबर (सेल|क्राइम|पुलिस)|ट्राई|trai|' +
      'ईडी|प्रवर्तन निदेशालय|इनकम टैक्स|आयकर|सुप्रीम कोर्ट|crime branch|narcotics|cyber cell|enforcement directorate|' +
      'आरबीआई|rbi|पुलिस (स्टेशन|थाने|थाना|अधिकारी|इंस्पेक्टर)|इंस्पेक्टर|inspector|police (station|officer)|' +
      'मुंबई पुलिस|दिल्ली पुलिस|mumbai police|delhi police)',
    )],
    label: { en: 'Caller claims to be police or an agency', hi: 'ख़ुद को पुलिस या एजेंसी बताया' },
  },
  {
    id: 'parcel_drugs', severity: 'amber', weight: 25, pattern: 'courier_customs',
    all: [
      r('(पार्सल|पार्शल|कूरियर|कुरियर|parcel|courier|पैकेट|package)'),
      r('(ड्रग्स?|ड्रग|नशील|एमडीएमए|mdma|drugs?|पासपोर्ट|passport|अवैध|illegal|गैरकानूनी|हथियार|weapons?|सीज|seized|जब्त)'),
    ],
    label: { en: 'Parcel with drugs or illegal goods', hi: 'पार्सल में ड्रग्स या ग़ैरक़ानूनी सामान' },
  },
  {
    id: 'aadhaar_misuse', severity: 'amber', weight: 20, pattern: 'digital_arrest',
    all: [
      r('(आधार|aadhaar|aadhar|पैन कार्ड|pan card|सिम कार्ड|sim card)'),
      r('(मनी लॉन्ड्रिंग|मनी लांड्रिंग|money laundering|अपराध|crime|केस दर्ज|case registered|एफआईआर|fir|गलत इस्तेमाल|misuse|लिंक है|linked)'),
    ],
    label: { en: 'Your Aadhaar or SIM is "linked to a crime"', hi: 'आपका आधार या सिम "अपराध से जुड़ा"' },
  },
  {
    id: 'threat', severity: 'amber', weight: 20, pattern: 'digital_arrest',
    all: [r('(गिरफ्तार|गिरफ्तारी|वारंट|warrant|अरेस्ट|arrest|जेल|jail|हिरासत|custody|कोर्ट केस|court case|सजा)')],
    label: { en: 'Threat of arrest or jail', hi: 'गिरफ़्तारी या जेल की धमकी' },
  },
  {
    id: 'safe_account', severity: 'red', weight: 45, pattern: 'digital_arrest',
    all: [r(
      '(सुरक्षित|सेफ|safe|सीक्रेट|secret|वेरिफिकेशन|verification|जांच|जाँच|आरबीआई|rbi|सरकारी|government) ?(के )?(खाते|खाता|अकाउंट|अकाउंट्स|account)' +
      '|(पैसे|पैसा|रकम|बचत|एफडी|fd|savings|money|funds) .{0,40}(ट्रांसफर|transfer|जमा|भेज).{0,40}(जांच|जाँच|वेरिफिकेशन|verification|वापस|refund)' +
      '|(जांच|जाँच|वेरिफिकेशन|verification) .{0,40}(पैसे|पैसा|रकम|money|funds) .{0,30}(ट्रांसफर|transfer|जमा|भेज)',
    )],
    label: { en: 'Asks you to move money to a "safe" account', hi: 'पैसे "सुरक्षित खाते" में भेजने को कहा' },
  },
  {
    id: 'remote_app', severity: 'red', weight: 40, pattern: 'kyc_block',
    all: [r('(एनीडेस्क|एनी डेस्क|anydesk|any desk|टीमव्यूअर|teamviewer|रस्टडेस्क|rustdesk|क्विक ?सपोर्ट|quick ?support|स्क्रीन ?शेयर|screen ?share|स्क्रीन शेयरिंग|apk|एपीके)')],
    label: { en: 'Asks you to install an app or share your screen', hi: 'ऐप डालने या स्क्रीन शेयर करने को कहा' },
  },
  {
    id: 'upi_pin', severity: 'red', weight: 45, pattern: 'upi_refund',
    all: [r('(यूपीआई|upi|यूपीई) ?(पिन|pin)|(पिन|pin) (डाल|डालि|डालें|डालो|enter|दर्ज|बता)|(एटीएम|atm|कार्ड|card) (का )?(पिन|pin|सीवीवी|cvv)|सीवीवी|cvv')],
    label: { en: 'Asks for your UPI PIN, card PIN or CVV', hi: 'यूपीआई पिन, कार्ड पिन या सीवीवी माँगा' },
  },
  {
    id: 'otp', severity: 'amber', weight: 25, pattern: 'kyc_block',
    all: [r('(ओटीपी|otp|ओ टी पी|वन टाइम पासवर्ड|कोड) ?(जो|आया|आएगा|मिला)?.{0,20}(बता|बोल|शेयर|share|tell|read|पढ़|पढ)')],
    label: { en: 'Asks you to read out a code (OTP)', hi: 'ओटीपी या कोड बताने को कहा' },
  },
  {
    id: 'kyc_block', severity: 'amber', weight: 30, pattern: 'kyc_block',
    all: [
      r('(केवाईसी|kyc|के वाई सी|पैन|pan|खाता|अकाउंट|account|कार्ड|card|सिम|sim)'),
      r('(बंद|ब्लॉक|block|blocked|suspend|सस्पेंड|फ्रीज|freeze|frozen|डीएक्टिवेट|deactivat|एक्सपायर|expire)'),
      r('(आज|अभी|तुरंत|घंटे|today|immediately|within|24 घंटे|24 hours|शाम तक|रात तक|urgent)'),
    ],
    label: { en: 'Account or KYC "blocked today"', hi: 'खाता या केवाईसी "आज बंद"' },
  },
  {
    id: 'electricity', severity: 'amber', weight: 35, pattern: 'electricity_cutoff',
    all: [r('(बिजली|लाइट|electricity|power)'), r('(काट|कट|cut|disconnect|डिस्कनेक्ट|बंद)'), r('(आज|tonight|today|रात|घंटे|minutes|मिनट)')],
    label: { en: 'Power cut "tonight" unless you pay', hi: 'आज रात बिजली कटने की धमकी' },
  },
  {
    id: 'relative_emergency', severity: 'amber', weight: 30, pattern: 'relative_emergency',
    all: [
      r('(बेटा|बेटे|बेटी|पोता|पोती|नाती|भांजा|भतीजा|आपका लड़का|आपका लडका|your son|your daughter|your grandson|your nephew)'),
      r('(एक्सीडेंट|accident|पकड़|पकड|गिरफ्तार|हिरासत|थाने|अस्पताल|hospital|arrested|custody|रेप|बलात्कार|केस)'),
      r('(पैसे|पैसा|रुपये|रुपए|money|send|भेज|ट्रांसफर|transfer|जमानत|bail|सेटलमेंट)'),
    ],
    label: { en: 'Says a family member is in trouble and needs money', hi: 'परिवार का कोई मुसीबत में, पैसे चाहिए' },
  },
  {
    id: 'task_job', severity: 'amber', weight: 30, pattern: 'investment_task',
    all: [r('(टास्क|task|लाइक कर|like कर|like karo|रिव्यू दे|review|रेटिंग|rating|टेलीग्राम|telegram|पार्ट टाइम|part time|गारंटीड रिटर्न|guaranteed return|डबल हो|double|ट्रेडिंग ग्रुप|trading group|आईपीओ अलॉटमेंट)')],
    label: { en: 'Easy money for tasks or "guaranteed returns"', hi: 'टास्क या "पक्का मुनाफ़ा" का लालच' },
  },
  {
    id: 'prize_fee', severity: 'amber', weight: 35, pattern: 'lottery_prize',
    all: [r('(लॉटरी|लाटरी|lottery|इनाम|prize|केबीसी|kbc|लकी ड्रा|lucky draw|जीत|won|winner)'), r('(फीस|fee|चार्ज|charge|टैक्स|tax|जीएसटी|gst|प्रोसेसिंग|processing|जमा|deposit)')],
    label: { en: 'A prize that needs a fee first', hi: 'इनाम के लिए पहले फ़ीस' },
  },
  {
    id: 'wrong_transfer', severity: 'amber', weight: 30, pattern: 'upi_refund',
    all: [r('(गलती से|by mistake|mistakenly|wrongly|गलत नंबर)'), r('(पैसे|पैसा|रुपये|amount|money|ट्रांसफर|transfer|भेज)'), r('(वापस|return|refund|लौटा)')],
    label: { en: '"Sent money by mistake, send it back"', hi: '"गलती से पैसे भेजे, वापस करो"' },
  },
  {
    id: 'sextortion', severity: 'red', weight: 45, pattern: 'sextortion_threat',
    all: [r('(अश्लील|न्यूड|nude|वीडियो|video|फोटो|photo)'), r('(वायरल|viral|अपलोड|upload|यूट्यूब|youtube|रिश्तेदारों|relatives|contacts)'), r('(पैसे|पैसा|money|delete|डिलीट|हटाने)')],
    label: { en: 'Threat to leak a video unless you pay', hi: 'वीडियो वायरल करने की धमकी' },
  },
  {
    id: 'loan_shame', severity: 'amber', weight: 30, pattern: 'loan_harassment',
    all: [r('(लोन|loan|कर्ज|उधार|emi|ईएमआई)'), r('(कॉन्टैक्ट्स|contacts|रिश्तेदारों|relatives|बदनाम|फोटो|photo|मॉर्फ|morph|वायरल|viral)')],
    label: { en: 'Loan recovery threats to shame you', hi: 'लोन वसूली में बदनाम करने की धमकी' },
  },
]

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFC')
    .replace(/़/g, '') // nukta: फ़ → फ
    .replace(/ँ/g, 'ं') // chandrabindu → anusvara
    .replace(/[।॥,.!?;:"“”'‘’()\[\]{}\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface Hit {
  id: string
  severity: Severity
  pattern: Pattern
  label: { en: string; hi: string }
}

export interface RuleResult {
  risk: number
  level: 'green' | 'amber' | 'red'
  pattern: Pattern
  hits: Hit[]
}

/** Score one window of call text. Red needs two red-severity signals, or one plus a claimed authority, or 80+. */
export function scoreRules(text: string): RuleResult {
  const t = normalize(text)
  const hits = SIGNALS.filter((s) => s.all.every((re) => re.test(t)))
  const risk = Math.min(100, hits.reduce((n, s) => n + s.weight, 0))
  const reds = hits.filter((h) => h.severity === 'red').length
  const authority = hits.some((h) => h.id === 'authority')
  const level = reds >= 2 || (reds >= 1 && authority) || risk >= 80 ? 'red' : risk >= 30 ? 'amber' : 'green'
  // The pattern is the one carrying the most weight.
  const byPattern = new Map<Pattern, number>()
  for (const h of hits) byPattern.set(h.pattern, (byPattern.get(h.pattern) ?? 0) + h.weight)
  const pattern = [...byPattern.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'none'
  return { risk, level, pattern, hits: hits.map(({ id, severity, pattern, label }) => ({ id, severity, pattern, label })) }
}
