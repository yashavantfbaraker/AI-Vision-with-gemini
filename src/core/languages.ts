export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  promptLanguage: string;
  greeting: string;
  safetyReminder: string;
  listeningLabel: string;
  stoppedLabel: string;
  readingLabel: string;
  describeLabel: string;
  emergencyText: string;
  voiceKeywords: string[];
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: "en-IN",
    name: "English",
    nativeName: "English",
    promptLanguage: "English",
    greeting:
      "AI Vision is ready. Camera is starting. Hold anywhere for half a second to talk, or tap Describe Surroundings.",
    safetyReminder:
      "Remember, AI Vision can make mistakes and does not replace a cane, guide dog, or human help.",
    listeningLabel: "I'm listening.",
    stoppedLabel: "Stopped.",
    readingLabel: "Reading text.",
    describeLabel: "Describing surroundings.",
    emergencyText:
      "Emergency safety mode. Please pause and check your footing. AI Vision can make mistakes and does not replace a white cane, guide dog, or human help. If you are in danger, call local emergency services or a trusted contact immediately.",
    voiceKeywords: ["english", "angrezi"],
  },
  {
    code: "hi-IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    promptLanguage: "Hindi",
    greeting:
      "एआई विज़न तैयार है। कैमरा शुरू हो रहा है। बोलने के लिए स्क्रीन पर कहीं भी दबाकर रखें।",
    safetyReminder:
      "ध्यान रखें, एआई गलती कर सकता है और यह छड़ी, गाइड डॉग या मानव सहायता की जगह नहीं लेता।",
    listeningLabel: "मैं सुन रहा हूँ।",
    stoppedLabel: "रोक दिया गया।",
    readingLabel: "पाठ पढ़ा जा रहा है।",
    describeLabel: "आसपास का वर्णन कर रहा हूँ।",
    emergencyText:
      "आपातकालीन सुरक्षा मोड। कृपया रुकें और अपने पैरों के नीचे की जगह जाँचें। मदद के लिए अपने नजदीकी व्यक्ति या आपातकालीन नंबर पर कॉल करें।",
    voiceKeywords: ["hindi", "हिन्दी", "हिंदी"],
  },
  {
    code: "kn-IN",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    promptLanguage: "Kannada",
    greeting:
      "ಎಐ ವಿಷನ್ ಸಿದ್ಧವಾಗಿದೆ. ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ. ಮಾತನಾಡಲು ಪರದೆಯ ಮೇಲೆ ಎಲ್ಲಾದರೂ ಒತ್ತಿ ಹಿಡಿಯಿರಿ.",
    safetyReminder:
      "ನೆನಪಿಡಿ, ಎಐ ತಪ್ಪುಗಳನ್ನು ಮಾಡಬಹುದು ಮತ್ತು ಇದು ಊರುಗೋಲು, ಮಾರ್ಗದರ್ಶಿ ನಾಯಿ ಅಥವಾ ಮಾನವ ಸಹಾಯಕ್ಕೆ ಬದಲಿಯಲ್ಲ.",
    listeningLabel: "ನಾನು ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ.",
    stoppedLabel: "ನಿಲ್ಲಿಸಲಾಗಿದೆ.",
    readingLabel: "ಪಠ್ಯವನ್ನು ಓದಲಾಗುತ್ತಿದೆ.",
    describeLabel: "ಸುತ್ತಮುತ್ತಲಿನ ವಿವರ ನೀಡುತ್ತಿದ್ದೇನೆ.",
    emergencyText:
      "ತುರ್ತು ಸುರಕ್ಷತಾ ಮೋಡ್. ದಯವಿಟ್ಟು ನಿಂತು ನಿಮ್ಮ ಸುತ್ತಮುತ್ತಲಿನ ದಾರಿಯನ್ನು ಪರಿಶೀಲಿಸಿ. ಸಹಾಯಕ್ಕಾಗಿ ತುರ್ತು ಸೇವೆಗೆ ಕರೆ ಮಾಡಿ.",
    voiceKeywords: ["kannada", "ಕನ್ನಡ"],
  },
  {
    code: "ta-IN",
    name: "Tamil",
    nativeName: "தமிழ்",
    promptLanguage: "Tamil",
    greeting:
      "ஏஐ விஷன் தயாராக உள்ளது. கேமரா தொடங்குகிறது. பேச திரை மீது அழுத்திப் பிடிக்கவும்.",
    safetyReminder:
      "நினைவில் கொள்ளுங்கள், ஏஐ தவறு செய்யலாம். இது வெள்ளைக் கோல் அல்லது மனித உதவிக்கு மாற்றாகாது.",
    listeningLabel: "நான் கேட்கிறேன்.",
    stoppedLabel: "நிறுத்தப்பட்டது.",
    readingLabel: "உரையைப் படிக்கிறேன்.",
    describeLabel: "சுற்றுப்புறத்தை விவரிக்கிறேன்.",
    emergencyText:
      "அவசர பாதுகாப்பு நிலை. தயவுசெய்து நின்று கவனமாகச் சரிபார்க்கவும். உதவிக்கு அவசர எண்ணை அழைக்கவும்.",
    voiceKeywords: ["tamil", "தமிழ்"],
  },
  {
    code: "te-IN",
    name: "Telugu",
    nativeName: "తెలుగు",
    promptLanguage: "Telugu",
    greeting:
      "ఏఐ విజన్ సిద్ధంగా ఉంది. కెమెరా ప్రారంభమవుతోంది. మాట్లాడటానికి స్క్రీన్‌పై ఎక్కడైనా నొక్కి పట్టుకోండి.",
    safetyReminder:
      "గుర్తుంచుకోండి, ఏఐ తప్పులు చేయవచ్చు మరియు ఇది కర్ర, గైడ్ డాగ్ లేదా మానవ సహాయానికి ప్రత్యామ్నాయం కాదు.",
    listeningLabel: "నేను వింటున్నాను.",
    stoppedLabel: "ఆపివేయబడింది.",
    readingLabel: "టెక్స్ట్ చదువుతున్నాను.",
    describeLabel: "చుట్టుపక్కల వివరిస్తున్నాను.",
    emergencyText:
      "అత్యవసర భద్రతా మోడ్. దయచేసి ఆగి మీ అడుగులను జాగ్రత్తగా పరిశీలించండి. సహాయం కోసం అత్యవసర నంబర్‌కు కాల్ చేయండి.",
    voiceKeywords: ["telugu", "తెలుగు"],
  },
  {
    code: "mr-IN",
    name: "Marathi",
    nativeName: "मराठी",
    promptLanguage: "Marathi",
    greeting:
      "एआय व्हिजन तयार आहे. कॅमेरा सुरू होत आहे. बोलण्यासाठी स्क्रीनवर कुठेही दाबून ठेवा.",
    safetyReminder:
      "लक्षात ठेवा, एआय चुका करू शकते आणि ते काठी किंवा मानवी मदतीची जागा घेऊ शकत नाही.",
    listeningLabel: "मी ऐकत आहे.",
    stoppedLabel: "थांबवले.",
    readingLabel: "मजकूर वाचत आहे.",
    describeLabel: "सभोवतालचे वर्णन करत आहे.",
    emergencyText:
      "आणीबाणी सुरक्षा मोड. कृपया थांबा आणि सुरक्षित जागेची खात्री करा. मदतीसाठी त्वरित कॉल करा.",
    voiceKeywords: ["marathi", "मराठी"],
  },
  {
    code: "bn-IN",
    name: "Bengali",
    nativeName: "বাংলা",
    promptLanguage: "Bengali",
    greeting:
      "এআই ভিশন প্রস্তুত। ক্যামেরা চালু হচ্ছে। কথা বলতে স্ক্রিনের যেকোনো জায়গায় চেপে ধরে রাখুন।",
    safetyReminder:
      "মনে রাখবেন, এআই ভুল করতে পারে এবং এটি সাদা ছড়ি বা মানুষের সাহায্যের বিকল্প নয়।",
    listeningLabel: "আমি শুনছি।",
    stoppedLabel: "থামানো হয়েছে।",
    readingLabel: "লেখা পড়া হচ্ছে।",
    describeLabel: "চারপাশ বর্ণনা করছি।",
    emergencyText:
      "জরুরি নিরাপত্তা মোড। অনুগ্রহ করে থামুন এবং সতর্ক থাকুন। সাহায্যের জন্য জরুরি নম্বরে কল করুন।",
    voiceKeywords: ["bengali", "bangla", "বাংলা"],
  },
  {
    code: "es-ES",
    name: "Spanish",
    nativeName: "Español",
    promptLanguage: "Spanish",
    greeting:
      "AI Vision está listo. Iniciando cámara. Mantén pulsado en cualquier lugar para hablar.",
    safetyReminder:
      "Recuerda que la IA puede cometer errores y no reemplaza un bastón, perro guía o ayuda humana.",
    listeningLabel: "Escuchando.",
    stoppedLabel: "Detenido.",
    readingLabel: "Leyendo texto.",
    describeLabel: "Describiendo el entorno.",
    emergencyText:
      "Modo de seguridad de emergencia. Detente y verifica el suelo. Si necesitas ayuda, llama a servicios de emergencia.",
    voiceKeywords: ["spanish", "español", "espanol"],
  },
  {
    code: "fr-FR",
    name: "French",
    nativeName: "Français",
    promptLanguage: "French",
    greeting:
      "AI Vision est prêt. La caméra démarre. Maintenez appuyé n'importe où pour parler.",
    safetyReminder:
      "N'oubliez pas que l'IA peut se tromper et ne remplace ni une canne blanche, ni un chien guide, ni une aide humaine.",
    listeningLabel: "Je vous écoute.",
    stoppedLabel: "Arrêté.",
    readingLabel: "Lecture du texte.",
    describeLabel: "Description des environs.",
    emergencyText:
      "Mode sécurité d'urgence. Arrêtez-vous et vérifiez vos appuis. Appelez les secours ou un proche si besoin.",
    voiceKeywords: ["french", "français", "francais"],
  },
];

export function getLanguageByCode(code: string): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}
