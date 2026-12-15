/**
 * Browser Web Speech API helper for announcing grocery product rack & shelf locations
 * in English or Tamil during Retail Sales Entry.
 */

export function buildRackAnnouncement(product, { lang = 'en', productNameFn } = {}) {
  if (!product) return '';
  const displayName =
    lang === 'ta'
      ? product.nameTa || (productNameFn ? productNameFn(product) : product.name)
      : product.name || (productNameFn ? productNameFn(product) : 'Product');

  const rack = String(product.rack || '').trim();
  const rackNo = String(product.rackNo || '').trim();
  const cleanRack = rack.replace(/^rack\s*/i, '');

  if (lang === 'ta') {
    if (cleanRack && rackNo) {
      return `${displayName}, ரேக் ${cleanRack}, ரேக் எண் ${rackNo}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    if (cleanRack) {
      return `${displayName}, ரேக் ${cleanRack}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    if (rackNo) {
      return `${displayName}, ரேக் எண் ${rackNo}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    return `${displayName} சேர்க்கப்பட்டது. ரேக் இடம் இன்னும் அமைக்கப்படவில்லை.`;
  }

  if (cleanRack && rackNo) {
    return `${displayName} is placed in Rack ${cleanRack}, the rack number is ${rackNo}. You can take the product from there.`;
  }
  if (cleanRack) {
    return `${displayName} is placed in Rack ${cleanRack}. You can take the product from there.`;
  }
  if (rackNo) {
    return `${displayName} is placed in rack number ${rackNo}. You can take the product from there.`;
  }
  return `${displayName} added. Storage rack location is not assigned yet.`;
}

export function announceProductLocation(product, { lang = 'en', productNameFn } = {}) {
  const message = buildRackAnnouncement(product, { lang, productNameFn });
  if (!message) return '';

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      const targetLang = lang === 'ta' ? 'ta-IN' : 'en-IN';
      utterance.lang = targetLang;
      utterance.rate = 0.96;
      utterance.pitch = 1;

      const voices = window.speechSynthesis.getVoices?.() || [];
      if (voices.length) {
        const prefix = lang === 'ta' ? 'ta' : 'en';
        const exact = voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase());
        const partial = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix));
        if (exact || partial) {
          utterance.voice = exact || partial;
        }
      }

      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  return message;
}
