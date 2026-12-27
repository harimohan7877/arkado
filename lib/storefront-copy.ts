import { withoutRetiredPaymentSettings } from "./settings-patch";
import { getEffectiveDeliveryText, getEffectiveTermsText } from "./legal";
import type { Settings } from "./store-types";

export const deliveryFaq = {
  question: "How do I get my notes after payment?",
  answer: "Ready kits are available instantly after payment confirmation, on your order page and by email. If your order needs preparation, we’ll email the links within 1 hour.",
};

const previousDeliveryFaq = "After PhonePe confirms payment, check your order page and email for your files. If a file is being prepared, check your order status for updates. WhatsApp is available for order support.";
const oldDeliveryFaq = "Pay securely with PhonePe (UPI, card or netbanking). Your download links appear instantly on screen and on your email — if a link is not ready yet, it will be sent within 1 hour on your email and WhatsApp.";
const utrDeliveryFaq = "After UPI payment, enter the 12-digit UTR. We'll send instant access to your WhatsApp or Gmail within 5-15 minutes.";

/** Update known outdated public defaults while honoring edited store copy. */
export function withCurrentDeliveryCopy(settings: Settings): Settings {
  const homepage = settings.homepage;
  const coursePage = settings.course_page;
  return {
    ...withoutRetiredPaymentSettings(settings),
    policies: {
      ...settings.policies,
      terms_of_service: getEffectiveTermsText(settings.policies),
      delivery_policy: getEffectiveDeliveryText(settings.policies?.delivery_policy),
    },
    about: settings.about && {
      ...settings.about,
      highlights: settings.about.highlights?.map((line) => {
        if (line === "Instant digital delivery — typically 5-15 minutes") return "Digital files sent by email";
        if (line === "Direct UPI payment (PhonePe / Paytm) — 0% extra fees" || line === "Secure online payment via PhonePe (UPI / Card / NetBanking) — instant delivery") return "Secure online payment via PhonePe";
        return line;
      }),
    },
    homepage: {
      ...homepage,
      faqs: homepage?.faqs?.length
        ? homepage.faqs.map((faq) => faq.answer === "After PhonePe confirms payment, check your order page and email for ready files. We’ll email links for materials still being prepared within 1 hour. For help, contact us on WhatsApp." || faq.answer === previousDeliveryFaq || faq.answer === oldDeliveryFaq || faq.answer === utrDeliveryFaq
          ? { ...faq, answer: deliveryFaq.answer }
          : faq)
        : [deliveryFaq,
          { question: "Can I print the PDFs?", answer: "Print-ready PDFs can be printed on A4 paper." },
          { question: "Need help with payment or your order?", answer: "Use WhatsApp Support or Track Order from the website." },
        ],
      promo_banner: {
        ...homepage?.promo_banner,
        bullets: (homepage?.promo_banner?.bullets?.length ? homepage.promo_banner.bullets : [
          "Exam-pattern analysis", "Topic-wise practice", "Free Sample PDF", "Printable A4 Format",
        ]).map((item) => item === "Instant Delivery" ? "Digital Delivery"
          : /^3,?000\s*[-–]\s*5,?000\+? Topic MCQs$/i.test(item) ? "Topic-wise MCQ practice"
          : item === "Last 5 Years Pattern Decoded" ? "5-year exam pattern analysis"
          : item === "Topic-Weightage Analysis" ? "Latest syllabus & topic weightage"
          : item === "Free Sample PDF" ? "Free PDF samples & demo tests" : item),
      },
      trust_features: homepage?.trust_features?.map((feature) => feature.title === "Instant Download" && feature.desc === "Get your files right away"
        ? { ...feature, title: "Digital Delivery", desc: "Access files from your order" }
        : feature),
    },
    course_page: {
      ...coursePage,
      instant_delivery_badge: coursePage?.instant_delivery_badge && coursePage.instant_delivery_badge !== "One-time payment • Instant WhatsApp & Gmail PDF access"
        ? coursePage.instant_delivery_badge
        : "One-time payment • Delivery by email",
      guarantees: (coursePage?.guarantees?.length ? coursePage.guarantees : [
        "Digital study material", "Order files sent by email", "Secure PhonePe payment",
      ]).map((item) => item === "Instant WhatsApp or Gmail Delivery" ? "Order files sent by email" : item),
    },
  };
}
