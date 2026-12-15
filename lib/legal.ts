/**
 * Shared legal text constants.
 *
 * Pure module — no Node.js imports, so it is safe to import from client
 * components (e.g. the /terms page) as well as server code.
 */

/** Fallback Terms of Service text used when admin settings don't define one. */
export const DEFAULT_TERMS_TEXT =
  "Arkado वेबसाइट का उपयोग करके आप निम्नलिखित शर्तों से सहमत होते हैं:\n1. इस प्लेटफ़ॉर्म पर उपलब्ध सभी अध्ययन सामग्री, प्रश्न बैंक और नोट्स केवल आपके व्यक्तिगत अध्ययन के लिए हैं।\n2. किसी भी सामग्री को पुनः बेचना, वाणिज्यिक उपयोग करना या सार्वजनिक रूप से इंटरनेट पर साझा करना कॉपीराइट कानून के तहत सख्त वर्जित है।\n3. कीमतें: सभी कीमतें भारतीय रुपये (INR) में हैं और सभी करों सहित हैं। वेबसाइट पर दिखाई गई कीमत ही भुगतान के समय लागू होती है।\n4. भुगतान और डिलीवरी: भुगतान PhonePe (UPI, कार्ड, नेटबैंकिंग) के माध्यम से होता है। भुगतान की पुष्टि के बाद तैयार सामग्री का Google Drive लिंक ऑर्डर पेज और ईमेल पर मिलता है। जो सामग्री अभी तैयार हो रही है उसका लिंक 1 घंटे के अंदर ईमेल पर भेजा जाएगा। सहायता के लिए WhatsApp पर संपर्क करें।\n5. खाता: खरीदारी बिना sign-in के guest के रूप में भी की जा सकती है। Sign-in करने पर आपके orders आपके dashboard में दिखते हैं, जहाँ से आप अपने download links कभी भी दोबारा पा सकते हैं।\n6. रद्दीकरण और रिफंड: डिजिटल उत्पाद होने के कारण भुगतान के बाद कोई रद्दीकरण (cancellation) window नहीं है — link मिलते ही order पूरा माना जाता है। रिफंड केवल दो स्थितियों में दिया जाता है: (a) एक ही course के लिए गलती से दो बार भुगतान हो गया हो, या (b) भुगतान के 24 घंटे के भीतर आपको link न मिला हो। इन स्थितियों में order ID और payment detail के साथ WhatsApp helpline 7852004401 या hello@arkado.store पर संपर्क करें — समस्या का समाधान 24–48 घंटे के अंदर किया जाएगा।\n7. किसी भी कानूनी विवाद के लिए क्षेत्राधिकार सरदारशहर (चूरू, राजस्थान) रहेगा।";

/**
 * Returns the effective Terms of Service text given the stored settings,
 * falling back to the default text.
 */
export function getEffectiveTermsText(policies?: { terms_of_service?: string } | null): string {
  const custom = policies?.terms_of_service?.trim();
  if (!custom || custom === previousTerms) return DEFAULT_TERMS_TEXT;
  if (custom === previousShortTerms) return custom.replace("WhatsApp या ईमेल", "ईमेल");
  return custom;
}

export const DEFAULT_DELIVERY_TEXT = "Arkado sirf digital products bechta hai — PDF notes, MCQ books, mock test papers aur CBT (computer-based test) material. Koi physical shipment, courier ya post nahi hota, isliye shipping charges bhi nahi lagte.\n\nDelivery kaise hoti hai: PhonePe se payment confirm hone ke baad taiyaar material ka Google Drive link order page par milta hai aur email par bheja jaata hai.\n\nDelivery kab tak: Agar material taiyaar ho raha hai, to link 1 ghante ke andar email par bheja jaayega. WhatsApp par order support milta hai.\n\nAgar link na mile: Payment ke 24 ghante ke andar link na mile to WhatsApp helpline 7852004401 ya hello@arkado.store par order ID aur payment detail ke saath sampark karo. Samasya ka samadhan 24–48 ghante ke andar kiya jayega.\n\nDhyan rahe: Delivery link sirf tumhare personal study ke liye hai. Link ko aage share karna, bechna ya sarvjanik roop se daalna mana hai (Terms of Service ke anusaar).";

// Match entire historical defaults only. Admin edits must survive unchanged.
const previousTerms = DEFAULT_TERMS_TEXT.replace("4. भुगतान और डिलीवरी: भुगतान PhonePe (UPI, कार्ड, नेटबैंकिंग) के माध्यम से होता है। भुगतान की पुष्टि के बाद तैयार सामग्री का Google Drive लिंक ऑर्डर पेज और ईमेल पर मिलता है। जो सामग्री अभी तैयार हो रही है उसका लिंक 1 घंटे के अंदर ईमेल पर भेजा जाएगा। सहायता के लिए WhatsApp पर संपर्क करें।", "4. भुगतान और तुरंत डिलीवरी: भुगतान PhonePe (UPI, कार्ड, नेटबैंकिंग) के माध्यम से सुरक्षित रूप से होता है। भुगतान सफल होते ही आपके खरीदे गए material का download link तुरंत screen पर दिखाया जाता है और आपके email ID पर भी भेजा जाता है (Google Drive link के रूप में)। अगर किसी exam का material अभी तैयार नहीं है, तो link 1 घंटे के अंदर आपके email और WhatsApp पर भेज दिया जाएगा।");
const previousShortTerms = "Arkado वेबसाइट का उपयोग करके आप निम्नलिखित शर्तों से सहमत होते हैं:\n1. इस प्लेटफ़ॉर्म पर उपलब्ध सभी अध्ययन सामग्री, प्रश्न बैंक और नोट्स केवल आपके व्यक्तिगत अध्ययन के लिए हैं।\n2. किसी भी सामग्री को पुनः बेचना, वाणिज्यिक उपयोग करना या सार्वजनिक रूप से इंटरनेट पर साझा करना कॉपीराइट कानून के तहत सख्त वर्जित है।\n3. भुगतान के पश्चात डिजिटल सामग्री का लिंक आपके पंजीकृत WhatsApp या ईमेल पर भेजा जाता है।\n4. किसी भी कानूनी विवाद के लिए क्षेत्राधिकार सरदारशहर (चूरू, राजस्थान) रहेगा।";
const previousDelivery = DEFAULT_DELIVERY_TEXT.replace("Delivery kaise hoti hai: PhonePe se payment confirm hone ke baad taiyaar material ka Google Drive link order page par milta hai aur email par bheja jaata hai.\n\nDelivery kab tak: Agar material taiyaar ho raha hai, to link 1 ghante ke andar email par bheja jaayega. WhatsApp par order support milta hai.", "Delivery kaise hoti hai: Payment confirm hone ke baad, product ka download/access link turant screen par dikhaya jaata hai aur tumhare diye gaye email ID par bhi bheja jaata hai (Google Drive link ke roop me).\n\nDelivery kab tak: Aam taur par payment ke turant baad link mil jaata hai. Agar kisi exam ka material abhi taiyaar nahi hai, to link 1 ghante ke andar tumhare email aur WhatsApp par bhej diya jaayega.");

export function getEffectiveDeliveryText(text?: string): string {
  return !text?.trim() || text.trim() === previousDelivery ? DEFAULT_DELIVERY_TEXT : text;
}
