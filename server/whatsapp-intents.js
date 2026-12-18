/**
 * Comprehensive Pakistani E-Commerce WhatsApp Reply Intent Engine.
 * Covers 80+ phrasing possibilities across English, Roman Urdu, Urdu script,
 * common spelling typos, emojis, and negation traps (e.g. "cancel nahi karna",
 * "galti se cancel ho gaya", "address sahi hai").
 */

// 1. Negation guards — checked first so we never cancel or overwrite by mistake.
export const NEGATION_GUARDS = [
  {
    id: "neg_cancel_en",
    blocks: "cancel",
    pattern: /\b(do\s*not|don'?t|dont|never|please\s*don'?t|stop)\s+(cancel|cancle|cansel)\b/i,
  },
  {
    id: "neg_cancel_ru",
    blocks: "cancel",
    pattern: /\b(cancel|cancle|cansel)\s+(nahi|nhi|ni|na|mat)\s*(karna|krna|karo|kro|karen|karein|kijye|kijiye)?\b/i,
  },
  {
    id: "neg_cancel_mistake",
    blocks: "cancel",
    pattern: /\b(galti|ghalti|accidentally|by\s+mistake)\s+(se|say)?\s*(cancel|cancle)\b/i,
  },
  {
    id: "neg_cancel_urdu",
    blocks: "cancel",
    pattern: /(کینسل\s*نہ|منسوخ\s*نہ|کینسل\s*نہیں|منسوخ\s*نہیں)/u,
  },
  {
    id: "neg_address_ok_ru",
    blocks: "address_change",
    pattern: /\b(address|pata|location)\s+(sahi|theek|thik|bilkul\s*sahi|ok|okay|correct|same)\s*(hai|he|h)?\b/i,
  },
  {
    id: "neg_address_no_change",
    blocks: "address_change",
    pattern: /\b(no|don'?t|nahi|nhi|ni|na)\s+(change|update|tabdeel)\s+(my\s+)?(address|pata|location)\b/i,
  },
  {
    id: "neg_address_no_change_ru",
    blocks: "address_change",
    pattern: /\b(address|pata|location)\s+(change|update|badal|tabdeel)\s+(nahi|nhi|ni|na|mat)\b/i,
  },
];

// 2. Categorized intent rules (80+ possibilities total).
export const INTENT_RULE_CATALOG = [
  // ================= CANCEL INTENT =================
  { id: "cancel_word", intent: "cancel", pattern: /\b(cancel|cancle|cansel|cancell|cncl|cancelling|canceled|cancelled)\b/i },
  { id: "cancel_want_en", intent: "cancel", pattern: /\b(i\s+)?(want|would\s+like|need|wish|have)\s+to\s+(cancel|cancle|stop|abort|drop|hold)\s*(my|the|this)?\s*(order|parcel|shipment|delivery)?\b/i },
  { id: "cancel_please_en", intent: "cancel", pattern: /\b(please|kindly|plz|pls)\s+(cancel|cancle|abort|drop)\b/i },
  { id: "cancel_dont_send_en", intent: "cancel", pattern: /\b(don'?t|do\s+not|dont)\s+(send|dispatch|ship|deliver|book|process)\b/i },
  { id: "cancel_no_need_en", intent: "cancel", pattern: /\b(no\s+longer\s+(need|want)|don'?t\s+want\s+(it|this|the\s+order)|not\s+interested\s+anymore|changed\s+my\s+mind|ordered\s+by\s+mistake|duplicate\s+order|wrong\s+order|no\s+cash|out\s+of\s+budget)\b/i },
  { id: "cancel_stop_en", intent: "cancel", pattern: /\b(stop|abort|halt|pause)\s+(the\s+|my\s+|this\s+)?(order|dispatch|delivery|parcel|shipment)\b/i },
  { id: "cancel_order_ru_kar", intent: "cancel", pattern: /\b(order|parcel|delivery)?\s*(cancel|cancle|cansel|cncl)\s*(kar|kr|karde|krde|kardo|krdo|karen|karein|karna|krna|dijiye|dein|dena|do)\b/i },
  { id: "cancel_mein_karna_ru", intent: "cancel", pattern: /\b(main|mein|mene|maine|mujhko|mujhe)\s+(apna\s+|yeh\s+|ye\s+)?(order|parcel)?\s*(cancel|cancle|band|khatam)\s*(karna|krna|karwana|krwana)\b/i },
  { id: "cancel_nahi_chahiye_ru", intent: "cancel", pattern: /\b(nahi|nhi|ni|na|nai)\s+(chahiye|chahye|chahiyay|chaiye|lena|leni|mangwana|mangwani)\b/i },
  { id: "cancel_order_nahi_ru", intent: "cancel", pattern: /\b(order|parcel|item|cheez|product|saman)\s+(nahi|nhi|ni|na|nai)\s*(chahiye|chahye|lena|bhejo|bhejna|bhejein)\b/i },
  { id: "cancel_na_bhejo_ru", intent: "cancel", pattern: /\b(na|mat|nahi|nhi)\s*(bhejo|bhejna|bhejein|bhejien|dispatch\s*karo|dispatch\s*kro)\b/i },
  { id: "cancel_rok_do_ru", intent: "cancel", pattern: /\b(rok|ruk|bund|band|khatam|khtm)\s*(do|dein|dena|karo|kro|kardo|krdo)\b/i },
  { id: "cancel_wapas_ru", intent: "cancel", pattern: /\b(wapas|wapis|return)\s*(kar|kr|kardo|krdo|bhej|lena)\b/i },
  { id: "cancel_galti_order_ru", intent: "cancel", pattern: /\b(galti|ghalti|galati)\s*(se|say)\s*(order|book|lag|ho)\s*(gaya|gya|gai)?\b/i },
  { id: "cancel_paise_nahi_ru", intent: "cancel", pattern: /\b(paisa|paise|cash|payment)\s*(nahi|nhi|ni)\s*(hai|he|hain|abhi)\b/i },
  { id: "cancel_urdu", intent: "cancel", pattern: /(کینسل|منسوخ|آرڈر\s*نہیں\s*چاہیے|نہیں\s*چاہیے|نہیں\s*لینا|مت\s*بھیجو|مت\s*بھیجیں|روک\s*دیں|روک\s*دو|ختم\s*کر\s*دیں)/u },

  // ================= ADDRESS CHANGE INTENT =================
  { id: "addr_change_en", intent: "address_change", pattern: /\b(change|update|edit|modify|fix|correct|replace|revise|alter|switch)\s+(my\s+|the\s+|this\s+)?(delivery\s+|shipping\s+|drop\s+|parcel\s+)?(address|adress|addres|adrs|location|loc|area|house|flat|apt|apartment|street|block|sector|landmark|city|destination)\b/i },
  { id: "addr_wrong_en", intent: "address_change", pattern: /\b(wrong|incorrect|incomplete|old|different|new|updated)\s+(delivery\s+|shipping\s+)?(address|adress|addres|adrs|location|city|area|house|flat|street|landmark)\b/i },
  { id: "addr_moved_en", intent: "address_change", pattern: /\b(i\s+)?(shifted|moved|relocated)\s*(to\s+a?\s*new\s*)?(house|home|flat|apartment|address|city|area|place)?\b/i },
  { id: "addr_deliver_different_en", intent: "address_change", pattern: /\b(deliver|send|ship|dispatch)\s+(it\s+|this\s+|the\s+order\s+)?(to|at)\s+(a\s+)?(different|new|another|other|office|home)\s+(address|location|place|area|city|house)\b/i },
  { id: "addr_forgot_landmark_en", intent: "address_change", pattern: /\b(add|include|put|write|mention|missed|forgot)\s+(my\s+|a\s+|the\s+)?(landmark|house\s*(no|number|#)|flat\s*(no|number|#)|street\s*(no|number|#)|block|sector|near)\b/i },
  { id: "addr_ru_mene_change", intent: "address_change", pattern: /\b(main|mein|mene|maine|mujhko|mujhe|humne|hmne)\s+(apna\s+|apni\s+|mera\s+|meri\s+|yeh\s+|ye\s+)?(delivery\s+|shipping\s+)?(address|adress|addres|adrs|pata|location|loc|ghar|shehar|city|ilaqa|area)\s*(ko\s+)?(change|update|edit|fix|badal|badalna|tabdeel|change\s*karna|change\s*krna|update\s*karna|update\s*krna)\b/i },
  { id: "addr_ru_mera_kardo", intent: "address_change", pattern: /\b(mera|meri|apna|apni|hamara|hmara)\s+(delivery\s+|shipping\s+)?(address|adress|addres|adrs|pata|location|city|area|ghar|makan)\s*(delivery\s+ka\s+)?(change|update|edit|fix|badal|tabdeel|theek|sahi)\s*(kar|kr|kardo|krdo|karde|krde|karen|karein|karna|krna|dein|do|dijiye)?\b/i },
  { id: "addr_ru_verb_first", intent: "address_change", pattern: /\b(change|update|badal|badlo|tabdeel|theek|sahi)\s+(kar\s*do|kr\s*do|kar\s*dein|kr\s*dein|karna\s*hai|krna\s*hai|karo|kro)\s*(mera|meri|apna|apni|my)?\s*(delivery\s+)?(address|adress|addres|pata|location|city|area|landmark)\b/i },
  { id: "addr_ru_galat", intent: "address_change", pattern: /\b(address|adress|addres|adrs|pata|location|city|shehar|house|flat|street|gali|block|sector|landmark)\s*(galat|ghalat|wrong|purana|incomplete|adhoora|miss|change|update|badal|badalna|badlein|tabdeel|nahi\s*hai|sahi\s*nahi)\b/i },
  { id: "addr_ru_galat_first", intent: "address_change", pattern: /\b(galat|ghalat|purana|naya|new|doosra|dusra|dosra|alag)\s*(delivery\s+)?(address|adress|addres|adrs|pata|location|city|shehar|ghar|jagah)\b/i },
  { id: "addr_ru_shift", intent: "address_change", pattern: /\b(ghar|home|house|flat|office|room|hostel|kamra)\s*(shift|change|tabdeel|badal)\s*(ho\s*gaya|ho\s*gya|kar\s*liya|kr\s*liya|kiya|hai|he)\b/i },
  { id: "addr_ru_dosri_jagah", intent: "address_change", pattern: /\b(doosre|dusre|dosre|doosri|dusri|dosri|naye|nayi|new|alag)\s+(address|pata|pate|location|jagah|ghar|office|shehar|city)\s*(pe|par|per|mein|me|ko)?\s*(bhejo|bhejna|bhejein|deliver|dispatch|send)?\b/i },
  { id: "addr_ru_office_bhejo", intent: "address_change", pattern: /\b(office|work|dukaan|shop|dost|bhai|ghar)\s*(ke\s+)?(address|pate)?\s*(pe|par|per)\s*(bhejo|bhejna|bhejein|deliver|dispatch)\b/i },
  { id: "addr_ru_landmark_add", intent: "address_change", pattern: /\b(landmark|nishani|qareeb|qreeb|nazdeek|near|makan\s*number|house\s*number|flat\s*number|gali\s*number)\s*(add|likh|likho|dal|daal|update|change|galat|ghalat|miss)\b/i },
  { id: "addr_ru_pin", intent: "address_change", pattern: /\b(google\s*map|location\s*pin|live\s*location|map\s*pin|pin\s*bhej)\b/i },
  { id: "addr_urdu", intent: "address_change", pattern: /(پتہ\s*تبدیل|پتہ\s*بدل|غلط\s*پتہ|نیا\s*پتہ|ایڈریس\s*تبدیل|ایڈریس\s*چینج|ایڈریس\s*بدل|غلط\s*ایڈریس|نیا\s*ایڈریس|لوکیشن\s*تبدیل|لوکیشن\s*چینج|گھر\s*شفٹ|دوسری\s*جگہ)/u },

  // ================= PHONE CHANGE INTENT =================
  { id: "phone_change_en", intent: "phone_change", pattern: /\b(change|update|edit|wrong|new|correct|different|another|other)\s+(my\s+|the\s+)?(phone|mobile|cell|contact|whatsapp|rider)\s*(no|num|number|#)?\b/i },
  { id: "phone_call_other_en", intent: "phone_change", pattern: /\b(call|contact|ring|reach)\s+(me\s+)?(on|at)\s+(this|another|different|other|new|my\s+other)\s*(no|num|number|phone)\b/i },
  { id: "phone_ru_change", intent: "phone_change", pattern: /\b(number|num|no|phone|mobile|mob|sim)\s*(change|update|badal|badalna|tabdeel|galat|ghalat|band|off|close)\b/i },
  { id: "phone_ru_dusra", intent: "phone_change", pattern: /\b(dusre|doosre|dosre|naye|is|iss)\s+(number|num|no|phone|mobile)\s*(pe|par|per)\s*(call|rabta|raabta|contact|msg|message)\b/i },
  { id: "phone_ru_band", intent: "phone_change", pattern: /\b(sim|phone|number|mobile)\s*(band|off|lost|ghum|gum|damage)\s*(hai|he|ho\s*gaya|ho\s*gya)\b/i },
  { id: "phone_urdu", intent: "phone_change", pattern: /(نمبر\s*تبدیل|نمبر\s*بدل|غلط\s*نمبر|دوسرے\s*نمبر|فون\s*نمبر)/u },

  // ================= RESCHEDULE / TIMING INTENT =================
  { id: "resched_tomorrow_en", intent: "reschedule", pattern: /\b(deliver|send|ship|dispatch|bring)\s+(it\s+)?(tomorrow|tmrw|next\s+week|on\s+(mon|tue|wed|thu|fri|sat|sun)\w*|after\s+\d|later|evening|morning|weekend)\b/i },
  { id: "resched_not_home_en", intent: "reschedule", pattern: /\b(not\s+(at\s+)?home|out\s+of\s+(station|city|town)|not\s+available|nobody\s+(at\s+)?home|hold\s+(my\s+|the\s+)?(order|delivery|parcel)|delay\s+(my\s+)?delivery|reschedule)\b/i },
  { id: "resched_ru_kal", intent: "reschedule", pattern: /\b(kal|parso|parson|aglay\s+haftay|agle\s+hafte|baad\s+mein|bad\s+me|shaam|sham|subah|raat|jumma|juma|itwar|somwar|mangal|budh|jumerat|hafta)\s*(ko\s+)?(deliver|dispatch|bhejo|bhejna|bhejein|bhej\s*dena|bhej\s*do|le\s*aana)\b/i },
  { id: "resched_ru_not_home", intent: "reschedule", pattern: /\b(ghar\s*(pe|par|per|mein|me)?\s*(nahi|nhi|ni)\s*(hun|hoon|hu|hain|h)|shehar\s*(se|say)\s*bahar|city\s*(se|say)\s*bahar|travel|safar|available\s*(nahi|nhi|ni)|hold\s*(kar|kr|kardo|krdo))\b/i },
  { id: "resched_ru_after_time", intent: "reschedule", pattern: /\b(\d{1,2}\s*(baje|bajay|pm|am))\s*(ke\s+)?(baad|bad|tak|pe|par)\b/i },
  { id: "resched_urdu", intent: "reschedule", pattern: /(کل\s*ڈیلیور|پرسوں|شام\s*کو|گھر\s*پر\s*نہیں|شہر\s*سے\s*باہر|بعد\s*میں\s*بھیجیں|ہولڈ\s*کر)/u },

  // ================= STATUS / TRACKING INTENT =================
  { id: "status_where_en", intent: "status", pattern: /\b(where\s+is\s+my\s+order|order\s+status|delivery\s+status|parcel\s+status|check\s+status|track\s+(my\s+)?(order|parcel)|tracking\s*(id|no|number|link|code)?|when\s+will\s+(it|my\s+order)\s+(arrive|reach|deliver)|eta|rider\s*(no|num|number|contact))\b/i },
  { id: "status_ru", intent: "status", pattern: /\b(order\s*kahan|parcel\s*kahan|kahan\s*pohancha|kahan\s*tak\s*aaya|kab\s*(tak\s+)?(aaye?ga|milega|pohanche?ga|deliver\s*hoga)|kitne\s*din|status\s*(bata|batao|bataen|batayein|check)|tracking\s*(de|do|dein|bhej|bhejo|number)|rider\s*(ka\s+)?number)\b/i },
  { id: "status_urdu", intent: "status", pattern: /(ٹریکنگ|آرڈر\s*کہاں|کب\s*ملے\s*گا|کب\s*آئے\s*گا|اسٹیٹس|رائیڈر\s*نمبر)/u },

  // ================= CONFIRM INTENT =================
  { id: "confirm_exact_en_ru", intent: "confirm", pattern: /^\s*(yes|yep|yeah|yup|ok|okay|k|kk|done|confirm|confirmed|approve|approved|proceed|haan|han|hanji|han\s*ji|ji|jee|ji\s*haan|jee\s*haan|g|g\s*haan|theek|thik|theek\s*hai|thik\s*hai|sahi\s*hai|bilkul|100%|👍|✅|✔️|👌)\s*[.!]*\s*$/iu },
  { id: "confirm_phrase_en", intent: "confirm", pattern: /\b(please\s+confirm|yes\s+confirm|confirm\s+(my|the|this)?\s*order|go\s+ahead|send\s+(it|my\s+order|the\s+parcel)|dispatch\s+(it|my\s+order|now|today)|i\s+confirm)\b/i },
  { id: "confirm_phrase_ru", intent: "confirm", pattern: /\b(confirm\s*(kar|kr|kardo|krdo|karde|krde|karen|karein|hai|he)|bhej\s*(do|dein|dena|dijiye)|dispatch\s*(kar|kr|kardo|krdo|kardein)|order\s*(ok|okay|confirm|theek|thik|sahi)\s*(hai|he)?|pack\s*(kar|kr|kardo|krdo))\b/i },
  { id: "confirm_urdu", intent: "confirm", pattern: /(کنفرم|جی\s*ہاں|ہاں\s*بھیج\s*دیں|بھیج\s*دیں|روانہ\s*کر\s*دیں|ٹھیک\s*ہے|درست\s*ہے)/u },
];

export function classifyCustomerMessage(rawText) {
  const normalized = String(rawText || "")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return {
      intent: "unknown",
      negated: false,
      blockedIntents: [],
      confidence: 0,
      ruleId: null,
      normalized: "",
    };
  }

  const blocked = new Set();
  for (const guard of NEGATION_GUARDS) {
    if (guard.pattern.test(normalized)) {
      blocked.add(guard.blocks);
    }
  }

  // Order of evaluation guarantees safety: cancel -> address_change -> phone_change -> reschedule -> status -> confirm
  for (const rule of INTENT_RULE_CATALOG) {
    if (blocked.has(rule.intent)) continue;
    if (rule.pattern.test(normalized)) {
      return {
        intent: rule.intent,
        negated: blocked.size > 0,
        blockedIntents: [...blocked],
        confidence: rule.intent === "confirm" ? 0.92 : 0.95,
        ruleId: rule.id,
        normalized,
      };
    }
  }

  return {
    intent: "unknown",
    negated: blocked.size > 0,
    blockedIntents: [...blocked],
    confidence: 0,
    ruleId: null,
    normalized,
  };
}

export function detectCustomerReplyIntent(rawText) {
  return classifyCustomerMessage(rawText).intent;
}

export function detectCancelIntent(rawText) {
  return classifyCustomerMessage(rawText).intent === "cancel";
}
