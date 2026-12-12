import type { LanguageCode, ModuleId } from '../types';

export interface LanguageConfig {
  code: LanguageCode;
  name: string;
  nativeName: string;
  speechLocale: string;
  welcome: string;
  tagline: string;
  navLabels: Record<ModuleId, string>;
  samplePrompts: string[];
}

export const LANGUAGES: Record<LanguageCode, LanguageConfig> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    speechLocale: 'en-IN',
    welcome: 'Welcome back',
    tagline: 'One Voice. Every Opportunity.',
    navLabels: {
      dashboard: 'Dashboard',
      assistant: 'Voice Assistant',
      dukaansaathi: 'DukaanSaathi',
      mandimitra: 'MandiMitra',
      kaamsaathi: 'KaamSaathi',
      seekhosaathi: 'SeekhoSaathi',
      exploresaathi: 'ExploreSaathi',
      activity: 'Activity History',
      reports: 'Reports & Analytics',
      integrations: 'Integrations',
      settings: 'Settings',
      profile: 'User Profile',
    },
    samplePrompts: [
      'How much are my total sales and pending payments?',
      'I completed two orders today and received 800 rupees',
      'Show me today’s tomato prices',
      'Add 450 rupees UPI sale for rice bags',
    ],
  },
  kn: {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    speechLocale: 'kn-IN',
    welcome: 'ಸ್ವಾಗತ',
    tagline: 'ಒಂದು ಧ್ವನಿ. ಪ್ರತಿಯೊಂದು ಅವಕಾಶ.',
    navLabels: {
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      assistant: 'ಧ್ವನಿ ಸಹಾಯಕ',
      dukaansaathi: 'ದುಕಾನ್‌ಸಾಥಿ',
      mandimitra: 'ಮಂಡಿಮಿತ್ರ',
      kaamsaathi: 'ಕಾಮ್‌ಸಾಥಿ',
      seekhosaathi: 'ಸೀಖೋಸಾಥಿ',
      exploresaathi: 'ಎಕ್ಸ್‌ಪ್ಲೋರ್‌ಸಾಥಿ',
      activity: 'ಚಟುವಟಿಕೆ ಇತಿಹಾಸ',
      reports: 'ವರದಿಗಳು',
      integrations: 'ಇಂಟಿಗ್ರೇಷನ್ಸ್',
      settings: 'ಸೆಟ್ಟಿಂಗ್ಸ್',
      profile: 'ಪ್ರೊಫೈಲ್',
    },
    samplePrompts: [
      'Nanna ivattina sales eshtu?',
      'ನನಗೆ ಎಷ್ಟು ಬಾಕಿ ಹಣ ಬರಬೇಕಿದೆ?',
      'ಇಂದು ಎರಡು ಆರ್ಡರ್ ಮುಗಿಸಿ 800 ರೂಪಾಯಿ ಪಡೆದೆ',
      'ಟೊಮೆಟೊ ಮಂಡಿ ಬೆಲೆ ತೋರಿಸಿ',
    ],
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    speechLocale: 'hi-IN',
    welcome: 'स्वागत है',
    tagline: 'एक आवाज़। हर अवसर।',
    navLabels: {
      dashboard: 'डैशबोर्ड',
      assistant: 'वॉइस असिस्टेंट',
      dukaansaathi: 'दुकानसाथी',
      mandimitra: 'मंडीमित्र',
      kaamsaathi: 'कामसाथी',
      seekhosaathi: 'सीखोसाथी',
      exploresaathi: 'एक्सप्लोरसाथी',
      activity: 'गतिविधि इतिहास',
      reports: 'रिपोर्ट और विश्लेषण',
      integrations: 'इंटीग्रेशन',
      settings: 'सेटिंग्स',
      profile: 'प्रोफ़ाइल',
    },
    samplePrompts: [
      'आज की मेरी कुल बिक्री कितनी है?',
      'ग्राहकों से कितना उधार लेना बाकी है?',
      'मैंने आज दो काम पूरे किए और 800 रुपये मिले',
      'आज टमाटर का मंडी भाव क्या है?',
    ],
  },
  ta: {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    speechLocale: 'ta-IN',
    welcome: 'நல்வரவு',
    tagline: 'ஒரு குரல். ஒவ்வொரு வாய்ப்பும்.',
    navLabels: {
      dashboard: 'முகப்பு',
      assistant: 'குரல் உதவியாளர்',
      dukaansaathi: 'துகான்சாத்தி',
      mandimitra: 'மண்டிமித்ரா',
      kaamsaathi: 'காம்சாத்தி',
      seekhosaathi: 'சீக்கோசாத்தி',
      exploresaathi: 'எக்ஸ்ப்ளோர்சாத்தி',
      activity: 'செயல்பாடு வரலாறு',
      reports: 'அறிக்கைகள்',
      integrations: 'இணைப்புகள்',
      settings: 'அமைப்புகள்',
      profile: 'சுயவிவரம்',
    },
    samplePrompts: [
      'இன்றைய மொத்த விற்பனை எவ்வளவு?',
      'வாடிக்கையாளர்களிடம் இருந்து வர வேண்டிய தொகை எவ்வளவு?',
      'இன்று இரண்டு ஆர்டர்கள் முடித்து 800 ரூபாய் பெற்றேன்',
      'தக்காளி மண்டி விலை காட்டு',
    ],
  },
  te: {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    speechLocale: 'te-IN',
    welcome: 'స్వాగతం',
    tagline: 'ఒక గొంతు. ప్రతి అవకాశం.',
    navLabels: {
      dashboard: 'డ్యాష్‌బోర్డ్',
      assistant: 'వాయిస్ అసిస్టెంట్',
      dukaansaathi: 'దుకాణ్‌సాథి',
      mandimitra: 'మండిమిత్ర',
      kaamsaathi: 'కామ్‌సాథి',
      seekhosaathi: 'సీఖోసాథి',
      exploresaathi: 'ఎక్స్‌ప్లోర్‌సాథి',
      activity: 'కార్యాచరణ చరిత్ర',
      reports: 'నివేదికలు',
      integrations: 'ఇంటిగ్రేషన్స్',
      settings: 'సెట్టింగ్స్',
      profile: 'ప్రొఫైల్',
    },
    samplePrompts: [
      'ఈరోజు నా మొత్తం అమ్మకాలు ఎంత?',
      'కస్టమర్ల నుండి రావలసిన బాకీ ఎంత?',
      'ఈరోజు రెండు ఆర్డర్లు పూర్తి చేసి 800 రూపాయలు పొందాను',
      'టమోటా మండి ధర చూపించు',
    ],
  },
};

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
