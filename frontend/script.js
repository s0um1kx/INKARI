/* ==========================================================================
   INKARI — Modern Handwriting-to-Font Engine
   Language-aware guideline sheets & primary alphabet pipeline.
   ========================================================================== */

import { compileFontInBrowser } from "./pipeline/client.js";

function initInkariApp() {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);

  // --- 1. Constants & Configurations ---
  const SCRIPTS = {
    bn: {
      name: 'Bengali',
      font: "'INKARI Bangla', 'Tiro Bangla', serif",
      fontLabel: 'INKARI Bangla (inkari-bengali.otf)',
      text: 'আমার বাংলা ভাষা ও নিজের হাতের লেখা। INKARI দিয়ে নিজের বাংলা ফন্ট বানান।',
      glyphs: 'অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহড়ঢ়য়ৎংঃঁািীুূৃেৈোৌ',
      sheetUrl: 'guideline-sheet-bengali.png',
      sheetFile: 'inkari-bengali-sheet.png',
      sheetName: 'Bengali Sheet (বাংলা)',
      sheetTitle: 'Get Bengali Guideline Sheet',
      sheetBadge: '10×6 Grid • 60 Cells',
      matrixTitle: 'Extracted Character Set (60 Glyphs)',
      modalTitle: 'Bengali Guideline Sheet (বাংলা)',
      modalDesc: 'A4 গ্রিডে ৬০টি ঘর এবং চারটি কোণার নির্দেশক চিহ্ন।',
      rosterTag: '60 Bengali Glyphs • All Supported Characters',
      rosterGroups: [
        { label: 'স্বরবর্ণ (Vowels • 11)', text: 'অ  আ  ই  ঈ  উ  ঊ  ঋ  এ  ঐ  ও  ঔ' },
        { label: 'ব্যঞ্জনবর্ণ ও বিশেষ চিহ্ন (Consonants & Specials • 39)', text: 'ক  খ  গ  ঘ  ঙ  চ  ছ  জ  ঝ  ঞ  ট  ঠ  ড  ঢ  ণ  ত  থ  দ  ধ  ন  প  ফ  ব  ভ  ম  য  র  ল  শ  ষ  স  হ  ড়  ঢ়  য়  ৎ  ং  ঃ  ঁ' },
        { label: 'কারচিহ্ন (Vowel Signs / Matras • 10)', text: 'া   ি   ী   ু   ূ   ৃ   ে   ৈ   ো   ৌ' }
      ],
      waterfall: [
        { size: '48px', cls: 'waterfall-48', text: 'আমার বাংলা ভাষা ও নিজের হাতের লেখা' },
        { size: '32px', cls: 'waterfall-32', text: 'INKARI দিয়ে তৈরি আপনার নিজস্ব বাংলা ফন্ট' },
        { size: '24px', cls: 'waterfall-24', text: 'আমি বাংলায় গান গাই, আমি বাংলায় কথা বলি' },
        { size: '18px', cls: 'waterfall-18', text: 'কাগজ আর কালির স্বাভাবিক টানে তৈরি আপনার নিজস্ব বাংলা ফন্ট।' }
      ],
      prose: 'কাগজে কলমে লেখা প্রতিটি হরফের নিজস্ব একটি টান থাকে। সেই স্বাভাবিক রেখাগুলোকে ধরে রেখে আপনার হাতের লেখাকে সরাসরি ডিজিটাল ফন্টে রূপান্তর করে INKARI।'
    },
    en: {
      name: 'English',
      font: "'INKARI', 'Kalam', cursive",
      fontLabel: 'INKARI Regular (inkari.otf)',
      text: 'The quick brown fox jumps over the lazy dog. 12345',
      glyphs: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?\'"()-:;@#$%&*+=/\\_[]{}<>',
      sheetUrl: 'guideline-sheet-english.png',
      sheetFile: 'inkari-english-sheet.png',
      sheetName: 'English Sheet (Latin)',
      sheetTitle: 'Get English Guideline Sheet',
      sheetBadge: '10×9 Grid • 90 Cells',
      matrixTitle: 'Extracted Character Set (90 Glyphs)',
      modalTitle: 'English Guideline Sheet (Latin)',
      modalDesc: 'A4 grid with 90 cells and four corner alignment marks.',
      rosterTag: '90 Glyphs • All Supported Characters',
      rosterGroups: [
        { label: 'Uppercase (A–Z)', text: 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z' },
        { label: 'Lowercase (a–z)', text: 'a b c d e f g h i j k l m n o p q r s t u v w x y z' },
        { label: 'Figures & Numbers (0–9)', text: '0 1 2 3 4 5 6 7 8 9' },
        { label: 'Punctuation & Symbols (28 Characters)', text: '. , ! ? \' " ( ) - : ; @ # $ % & * + = / \\ _ [ ] { } < >' }
      ],
      waterfall: [
        { size: '48px', cls: 'waterfall-48', text: 'The quick brown fox jumps over the lazy dog.' },
        { size: '32px', cls: 'waterfall-32', text: 'Pack my box with five dozen liquor jugs.' },
        { size: '24px', cls: 'waterfall-24', text: 'Sphinx of black quartz, judge my vow. 0123456789' },
        { size: '18px', cls: 'waterfall-18', text: 'How vexingly quick daft zebras jump! Handwritten rhythm preserved in OpenType.' }
      ],
      prose: 'Handwriting carries the natural rhythm and varying pressure of a real pen. INKARI converts those strokes into clean vector glyphs while preserving your natural character spacing.'
    },
    hi: {
      name: 'Hindi',
      font: "'INKARI Hindi', 'Tiro Devanagari Hindi', 'Kalam', serif",
      fontLabel: 'INKARI Hindi (inkari-hindi.otf)',
      text: 'नमस्ते, अपने हाथ की लिखाई को डिजिटल फॉन्ट में बदलें। १२३४५',
      glyphs: 'अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहड़ढ़ंःँ्ािीुूृेैोौ',
      sheetUrl: 'guideline-sheet-hindi.png',
      sheetFile: 'inkari-hindi-sheet.png',
      sheetName: 'Hindi Sheet (हिन्दी)',
      sheetTitle: 'Get Hindi Guideline Sheet',
      sheetBadge: '10×6 Grid • 60 Cells',
      matrixTitle: 'Extracted Character Set (60 Glyphs)',
      modalTitle: 'Hindi Guideline Sheet (हिन्दी)',
      modalDesc: 'A4 ग्रिड में ६० खाने और चारों कोनों के चौकोर निशान।',
      rosterTag: '60 Devanagari Glyphs • Primary Characters',
      rosterGroups: [
        { label: 'स्वर (Vowels • 11)', text: 'अ  आ  इ  ई  उ  ऊ  ऋ  ए  ऐ  ओ  औ' },
        { label: 'व्यंजन व योगवाह (Consonants • 39)', text: 'क  ख  ग  घ  ङ  च  छ  ज  झ  ञ  ट  ठ  ड  ढ  ण  त  थ  द  ध  न  प  फ  ब  भ  म  य  र  ल  व  श  ष  स  ह  ड़  ढ़  ं  ः  ँ  ्' },
        { label: 'मात्राएँ (Vowel Signs • 10)', text: 'ा   ि   ी   ु   ू   ृ   े   ै   ो   ौ' }
      ],
      waterfall: [
        { size: '48px', cls: 'waterfall-48', text: 'अपने हाथ की लिखावट से बना सुंदर डिजिटल फ़ॉन्ट' },
        { size: '32px', cls: 'waterfall-32', text: 'कागज़ और कलम की स्वाभाविकता हर अक्षर में मौजूद' },
        { size: '24px', cls: 'waterfall-24', text: 'देवनागरी लिपि के स्वर, व्यंजन और मात्राओं का संग्रह' },
        { size: '18px', cls: 'waterfall-18', text: 'हाथ से लिखे अक्षरों में कागज़ और स्याही की एक सहज लय होती है।' }
      ],
      prose: 'कागज़ पर स्याही से लिखे हर अक्षर में हाथ की एक स्वाभाविक गति होती है। INKARI उसी लिखावट को सीधे डिजिटल फ़ॉन्ट में ढालता है, ताकि अक्षरों का मूल रूप बना रहे।'
    },
    ta: {
      name: 'Tamil',
      font: "'Kavivanar', cursive",
      fontLabel: 'Kavivanar (Tamil preview)',
      text: 'வணக்கம், உங்கள் கையெழுத்தை எழுத்துருவாக மாற்றுங்கள்.',
      glyphs: 'அஆஇஈஉஊஎஏஐஒஓஔஃகஙசஞடணதநபமயரலவழளறனஜஶஷஸஹாிீுூெேைொோௌ்௦௧௨௩௪௫௬௭௮௯',
      sheetUrl: 'sheets/inkari-sheet-ta-v2.png',
      sheetFile: 'inkari-tamil-sheet.png',
      sheetName: 'Tamil Sheet (தமிழ்)',
      sheetTitle: 'Get Tamil Guideline Sheet',
      sheetBadge: '58 Cells · v2 Sheet',
      matrixTitle: 'Extracted Character Set (58 Glyphs)',
      modalTitle: 'Tamil Guideline Sheet (தமிழ்)',
      modalDesc: '58 தமிழ் எழுத்துக்கள் மற்றும் நான்கு மூலை குறிப்பான்கள் கொண்ட A4 தாள்.',
      rosterTag: '58 Tamil Glyphs',
      rosterGroups: [],
      waterfall: [],
      prose: ''
    },
    te: {
      name: 'Telugu',
      font: "'Ramabhadra', sans-serif",
      fontLabel: 'Ramabhadra (Telugu preview)',
      text: 'నమస్కారం, మీ చేతిరాతను ఫాంట్‌గా మార్చుకోండి.',
      glyphs: 'అఆఇఈఉఊఋౠఎఏఐఒఓఔంఃఁకఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలవశషసహళఱాిీుూృౄెేైొోౌ్',
      sheetUrl: 'sheets/inkari-sheet-te-v2.png',
      sheetFile: 'inkari-telugu-sheet.png',
      sheetName: 'Telugu Sheet (తెలుగు)',
      sheetTitle: 'Get Telugu Guideline Sheet',
      sheetBadge: '66 Cells · v2 Sheet',
      matrixTitle: 'Extracted Character Set (66 Glyphs)',
      modalTitle: 'Telugu Guideline Sheet (తెలుగు)',
      modalDesc: '66 తెలుగు అక్షరాలు మరియు నాలుగు మూలల గుర్తులతో కూడిన A4 షీట్.',
      rosterTag: '66 Telugu Glyphs',
      rosterGroups: [],
      waterfall: [],
      prose: ''
    }
  };

  // 60 Bengali Primary Characters: 11 স্বরবর্ণ, 39 ব্যঞ্জনবর্ণ, 10 কারচিহ্ন
  const BENGALI_STUDIO_GLYPHS = [
    'অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'ঋ', 'এ', 'ঐ', 'ও', 'ঔ',
    'ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ', 'ঝ', 'ঞ',
    'ট', 'ঠ', 'ড', 'ঢ', 'ণ', 'ত', 'থ', 'দ', 'ধ', 'ন',
    'প', 'ফ', 'ব', 'ভ', 'ম', 'য', 'র', 'ল', 'শ', 'ষ',
    'স', 'হ', 'ড়', 'ঢ়', 'য়', 'ৎ', 'ং', 'ঃ', 'ঁ',
    'া', 'ি', 'ী', 'ু', 'ূ', 'ৃ', 'ে', 'ৈ', 'ো', 'ৌ'
  ];

  // 60 Hindi Primary Characters: 11 स्वर, 39 व्यंजन/योगवाह, 10 मात्राएँ
  const HINDI_STUDIO_GLYPHS = [
    'अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ए', 'ऐ', 'ओ', 'औ',
    'क', 'ख', 'ग', 'घ', 'ङ',
    'च', 'छ', 'ज', 'झ', 'ञ',
    'ट', 'ठ', 'ड', 'ढ', 'ण',
    'त', 'थ', 'द', 'ध', 'न',
    'प', 'फ', 'ब', 'भ', 'म',
    'य', 'र', 'ल', 'व',
    'श', 'ष', 'स', 'ह',
    'ड़', 'ढ़',
    'ं', 'ः', 'ँ', '्',
    'ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ'
  ];

  const LATIN_STUDIO_GLYPHS = Array.from(SCRIPTS.en.glyphs);
  const TAMIL_STUDIO_GLYPHS = Array.from('அஆஇஈஉஊஎஏஐஒஓஔஃகஙசஞடணதநபமயரலவழளறனஜஶஷஸஹாிீுூெேைொோௌ்௦௧௨௩௪௫௬௭௮௯');
  const TELUGU_STUDIO_GLYPHS = Array.from('అఆఇఈఉఊఋౠఎఏఐఒఓఔంఃఁకఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలవశషసహళఱాిీుూృౄెేైొోౌ్');

  const DEMO_FONTS = {
    en: {
      file: 'inkari.otf',
      family: 'INKARI',
      font: "'INKARI', 'Kalam', cursive",
      text: 'The quick brown fox jumps over the lazy dog. 12345'
    },
    bn: {
      file: 'inkari-bengali.otf',
      family: 'INKARI Bangla',
      font: "'INKARI Bangla', 'Tiro Bangla', serif",
      text: 'আমার বাংলা ভাষা ও নিজের হাতের লেখা। INKARI দিয়ে তৈরি আপনার নিজস্ব বাংলা ফন্ট।'
    },
    hi: {
      file: 'inkari-hindi.otf',
      family: 'INKARI Hindi',
      font: "'INKARI Hindi', 'Tiro Devanagari Hindi', 'Kalam', serif",
      text: 'नमस्ते, अपने हाथ की लिखाई को डिजिटल फॉन्ट में बदलें। १२३४५'
    }
  };

  // --- 2. State ---
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let currentScript = 'en';
  let activeUploadId = null;
  let activeSelectedFile = null;
  let activeFontBytes = null;
  let activeFontFormat = 'ttf';
  let activeFontBlobUrl = null;
  let remoteShareId = null;
  let publishInFlightPromise = null;
  let currentLoadedFontFamily = null;
  let currentLoadedFontFace = null;
  let isDemoFont = false;
  let skippedBlankGlyphs = new Set();
  let toastTimer = null;
  let resultRevealTimer = null;
  let compileGeneration = 0;

  // --- 3. DOM Elements ---
  // Views & Global Navigation
  const landingView = $('#landing-view');
  const studioView = $('#studio-view');
  const navLaunchStudio = $('#nav-launch-studio');
  const heroEnterStudio = $('#hero-enter-studio');
  const ctaEnterStudio = $('#cta-enter-studio');
  const studioBackBtn = $('#studio-back-btn');
  const toastEl = $('#toast');
  const privacyModal = $('#privacy-modal');
  const navPrivacyBtn = $('#nav-privacy-btn');
  const footerPrivacyBtn = $('#footer-privacy-btn');
  const closePrivacyBtn = $('#close-privacy-btn');
  const btnModalUnderstand = $('#btn-modal-understand');

  // Feedback & Bug Reporting Elements
  const feedbackModal = $('#feedback-modal');
  const navFeedbackBtn = $('#nav-feedback-btn');
  const footerFeedbackBtn = $('#footer-feedback-btn');
  const closeFeedbackBtn = $('#close-feedback-btn');
  const btnCancelFeedback = $('#btn-cancel-feedback');
  const feedbackForm = $('#feedback-form');
  const feedbackCategory = $('#feedback-category');
  const feedbackMessage = $('#feedback-message');
  const feedbackContact = $('#feedback-contact');
  const feedbackCharCount = $('#feedback-char-count');
  const feedbackContextGroup = $('#feedback-context-group');
  const feedbackDiagScript = $('#feedback-diag-script');
  const feedbackDiagUpload = $('#feedback-diag-upload');
  const feedbackDiagError = $('#feedback-diag-error');
  const btnSubmitFeedback = $('#btn-submit-feedback');
  let lastPipelineError = null;

  // Specimen Section
  const heroLiveText = $('#hero-live-text');
  const scriptTabButtons = $$('.script-tabs .tab-btn');
  const cellsContainer = $('#cells');
  const bigGlyph = $('#big');
  const cpReadout = $('#cp');

  // Studio Ingest & Dropzone
  const dropzone = $('#dropzone');
  const dropzoneIdle = $('#dropzone-idle');
  const dropzonePreview = $('#dropzone-preview');
  const fileInput = $('#file-input');
  const previewImg = $('#preview');
  const btnRemovePhoto = $('#btn-remove-photo');
  const btnChangePhoto = $('#btn-change-photo');
  const fileMetaName = $('#file-meta-name');
  const fileMetaSize = $('#file-meta-size');

  // Legal & Actions
  const legalCheckbox = $('#consent-checkbox') || $('#legal-consent');
  const btnCompile = $('#btn-compile') || $('#generate-button');
  const compileConsentWarning = $('#compile-consent-warning');
  const linkReadTerms = $('#link-read-terms');

  // Stage Switching Elements (Atelier Two-Stage Flow)
  const tabStageSheet = $('#tab-stage-sheet');
  const tabStageWorkbench = $('#tab-stage-workbench');
  const stageSheetPanel = $('#stage-sheet-panel');
  const stageWorkbenchPanel = $('#stage-workbench-panel');
  const btnProceedToUpload = $('#btn-proceed-to-upload');
  const btnBackToSheet = $('#btn-back-to-sheet');

  // Studio Progress & Results
  const stepProgress = $('#step-progress');
  const progressText = $('#progress-text');
  const monitorPercent = $('#monitor-percent');
  const monitorProgressFill = $('#monitor-progress-fill');
  const monitorProgressbar = $('#monitor-progressbar');
  const monitorStepBadge = $('#monitor-step-badge');
  const studioEmptyState = $('#studio-empty-state');
  const studioProcessingState = $('#studio-processing-state');
  const stepResult = $('#step-result');
  const downloadFontLink = $('#download-font');
  const btnShareFont = $('#btn-share-font');
  const resultStatusLabel = $('#result-status-label');
  const resultStatusBadge = $('#result-status-badge');
  const previewText = $('#preview-text');
  const previewSize = $('#preview-size');
  const studioSizeVal = $('#studio-size-val');
  const previewNote = $('#preview-note');
  const studioLoadDemoBtn = $('#studio-load-demo-btn');
  const btnCopyCss = $('#btn-copy-css');
  const btnToggleMatrix = $('#btn-toggle-matrix');
  const glyphMatrixDrawer = $('#glyph-matrix-drawer');
  const glyphGrid = $('#glyph-grid');

  // Card 1 Showcase & Modal Elements
  const sheetScriptPills = $$('.sheet-script-picker .sheet-script-pill');
  const workbenchScriptPills = $$('.workbench-script-picker .workbench-script-pill');
  const sheetPreviewShowcase = $('#sheet-preview-showcase');
  const sheetZoomHintBtn = $('#sheet-zoom-hint-text');
  const studioSheetImg = $('#studio-sheet-img');
  const studioSheetBadge = $('#studio-sheet-badge');
  const sheetLightboxModal = $('#sheet-lightbox-modal');
  const sheetModalBackdrop = $('#sheet-modal-backdrop');
  const btnCloseSheetModal = $('#btn-close-sheet-modal');
  const modalSheetTitle = $('#modal-sheet-title');
  const modalSheetDesc = $('#modal-sheet-desc');
  const modalSheetImg = $('#modal-sheet-img');
  const modalDownloadSheet = $('#modal-download-sheet');

  // --- 4. Helper Functions ---
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastEl.classList.add('visible');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
      toastEl.hidden = true;
    }, 2800);
  }
  window.showToast = showToast;

  function inspectGlyph(ch) {
    if (bigGlyph) {
      bigGlyph.textContent = ch;
      bigGlyph.style.fontFamily = SCRIPTS[currentScript].font;
    }
    if (cpReadout) {
      const codePoint = ch.codePointAt(0);
      cpReadout.textContent = codePoint 
        ? 'U+' + codePoint.toString(16).toUpperCase().padStart(4, '0') 
        : 'U+????';
    }
    if (cellsContainer) {
      cellsContainer.querySelectorAll('button').forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.textContent === ch ? 'true' : 'false');
      });
    }
  }

  function populateCharacterMatrix(scriptKey) {
    if (!cellsContainer) return;
    cellsContainer.innerHTML = '';
    const script = SCRIPTS[scriptKey] || SCRIPTS.bn;
    const glyphs = Array.from(script.glyphs);

    glyphs.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = ch;
      btn.style.fontFamily = script.font;
      btn.addEventListener('click', () => {
        inspectGlyph(ch);
        if (heroLiveText) {
          heroLiveText.value += ch;
          heroLiveText.focus();
        }
      });
      cellsContainer.appendChild(btn);
    });

    if (glyphs.length > 0) {
      inspectGlyph(glyphs[0]);
    }
  }

  function renderStudioGlyphMatrix() {
    if (!glyphGrid) return;
    glyphGrid.innerHTML = '';
    let chars = BENGALI_STUDIO_GLYPHS;
    let fontFallback = "'INKARI Bangla', 'Tiro Bangla', serif";
    if (currentScript === 'en') {
      chars = LATIN_STUDIO_GLYPHS;
      fontFallback = "'INKARI', 'Kalam', cursive";
    } else if (currentScript === 'hi') {
      chars = HINDI_STUDIO_GLYPHS;
      fontFallback = "'INKARI Hindi', 'Tiro Devanagari Hindi', 'Kalam', serif";
    } else if (currentScript === 'ta') {
      chars = TAMIL_STUDIO_GLYPHS;
      fontFallback = "'Kavivanar', cursive";
    } else if (currentScript === 'te') {
      chars = TELUGU_STUDIO_GLYPHS;
      fontFallback = "'Ramabhadra', sans-serif";
    }

    for (const ch of chars) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'glyph-cell';
      if (skippedBlankGlyphs.has(ch)) {
        b.classList.add('glyph-missing');
        b.title = `${ch} (blank on uploaded sheet)`;
      } else {
        b.title = ch;
      }
      b.textContent = ch;
      b.style.fontFamily = currentLoadedFontFamily ? `"${currentLoadedFontFamily}", ${fontFallback}` : fontFallback;
      b.addEventListener('click', () => {
        if (previewText) {
          previewText.value += ch;
          previewText.focus();
        }
      });
      glyphGrid.appendChild(b);
    }
  }

  function updateSpecimenDeck(scriptKey) {
    const s = SCRIPTS[scriptKey] || SCRIPTS.bn;
    const deckTag = $('#specimen-deck-tag');
    const deckRoster = $('#specimen-deck-roster');
    const deckWaterfall = $('#specimen-deck-waterfall');
    const deckProse = $('#specimen-deck-prose');

    if (deckTag && s.rosterTag) {
      deckTag.textContent = s.rosterTag;
    }

    if (deckRoster && s.rosterGroups) {
      deckRoster.innerHTML = s.rosterGroups.map((g) => `
        <div>
          <span class="meta-label">${g.label}</span>
          <div class="specimen-alphabet-row" style="font-family: ${s.font};">${g.text}</div>
        </div>
      `).join('');
    }

    if (deckWaterfall && s.waterfall) {
      deckWaterfall.innerHTML = s.waterfall.map((row) => `
        <div class="waterfall-row">
          <span class="waterfall-size">${row.size}</span>
          <p class="waterfall-text ${row.cls}" style="font-family: ${s.font};">${row.text}</p>
        </div>
      `).join('');
    }

    if (deckProse && s.prose) {
      deckProse.textContent = s.prose;
      deckProse.style.fontFamily = s.font;
    }
  }

  function setScript(key) {
    if (!SCRIPTS[key]) return;
    const prevScript = currentScript;
    const hadCompiledFont = !isDemoFont && Boolean(activeFontBytes);
    currentScript = key;
    const s = SCRIPTS[key];

    document.documentElement.style.setProperty('--font-hand', s.font);

    scriptTabButtons.forEach((b) => {
      const active = b.dataset.k === key;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    // Sync Card 1 language selector pills
    sheetScriptPills.forEach((pill) => {
      const active = pill.dataset.script === key;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    // Sync Card 2 workbench language selector pills
    workbenchScriptPills.forEach((pill) => {
      const active = pill.dataset.script === key;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (heroLiveText) {
      heroLiveText.value = s.text;
      heroLiveText.style.fontFamily = s.font;
    }

    const specimenFontBadge = $('#specimen-font-badge');
    if (specimenFontBadge && s.fontLabel) {
      specimenFontBadge.innerHTML = `Active Typeface: <strong>${s.fontLabel}</strong>`;
    }

    // Dynamic Sheet Links & Meta Sync across studio workspace and lightbox modal
    const studioDownloadSheet = $('#studio-download-sheet');
    if (studioDownloadSheet) {
      studioDownloadSheet.href = s.sheetUrl;
      studioDownloadSheet.setAttribute('download', s.sheetFile);
    }

    // Update Studio Card 1 visual preview showcase
    if (studioSheetImg && s.sheetUrl) {
      studioSheetImg.src = s.sheetUrl;
      studioSheetImg.alt = `${s.sheetName} Preview`;
    }
    if (studioSheetBadge && s.sheetBadge) {
      studioSheetBadge.textContent = s.sheetBadge;
    }

    // Update Lightbox Modal content
    if (modalSheetImg && s.sheetUrl) modalSheetImg.src = s.sheetUrl;
    if (modalSheetTitle && s.modalTitle) modalSheetTitle.textContent = s.modalTitle;
    if (modalSheetDesc && s.modalDesc) modalSheetDesc.textContent = s.modalDesc;
    if (modalDownloadSheet && s.sheetUrl) {
      modalDownloadSheet.href = s.sheetUrl;
      modalDownloadSheet.setAttribute('download', s.sheetFile);
      modalDownloadSheet.textContent = `Download ${s.sheetName} (A4)`;
    }

    const studioSheetTitle = $('#studio-sheet-title');
    if (studioSheetTitle && s.sheetTitle) studioSheetTitle.textContent = s.sheetTitle;
    const studioSheetBtnLabel = $('#studio-sheet-btn-label');
    if (studioSheetBtnLabel && s.sheetName) {
      studioSheetBtnLabel.textContent = `Download ${s.sheetName}`;
    }
    const matrixDrawerTitle = $('#matrix-drawer-title');
    if (matrixDrawerTitle && s.matrixTitle) matrixDrawerTitle.textContent = s.matrixTitle;

    if (studioLoadDemoBtn) {
      studioLoadDemoBtn.hidden = !DEMO_FONTS[key];
    }

    if (isDemoFont) {
      if (DEMO_FONTS[key]) {
        applyDemoFont(key, false);
      } else {
        resetCompiledFont(false);
        showToast(`Sample preview is available for English, Bengali, and Hindi. Upload a filled ${s.name} sheet to preview.`);
      }
    } else if (hadCompiledFont && key !== prevScript) {
      resetCompiledFont(false);
      showToast(`Switched to ${s.name}. Upload a ${s.name} sheet to generate a font.`);
    } else if (remoteShareId && !activeFontBytes && previewText) {
      previewText.value = s.text;
      previewText.style.fontFamily = currentLoadedFontFamily ? `"${currentLoadedFontFamily}", ${s.font}` : s.font;
    }

    populateCharacterMatrix(key);
    renderStudioGlyphMatrix();
    updateSpecimenDeck(key);
  }

  function setResultStatus(label, isWarning = false) {
    if (resultStatusLabel) resultStatusLabel.textContent = label;
    if (resultStatusBadge) resultStatusBadge.classList.toggle('is-warning', isWarning);
  }

  function resetCompiledFont(renderMatrix = true, clearHash = true) {
    compileGeneration += 1;
    if (resultRevealTimer) {
      clearTimeout(resultRevealTimer);
      resultRevealTimer = null;
    }
    if (stepProgress) stepProgress.hidden = true;
    if (activeFontBlobUrl) {
      URL.revokeObjectURL(activeFontBlobUrl);
      activeFontBlobUrl = null;
    }
    if (currentLoadedFontFace && document.fonts && typeof document.fonts.delete === 'function') {
      document.fonts.delete(currentLoadedFontFace);
    }
    currentLoadedFontFace = null;
    activeFontBytes = null;
    activeFontFormat = 'ttf';
    activeUploadId = null;
    remoteShareId = null;
    publishInFlightPromise = null;
    currentLoadedFontFamily = null;
    isDemoFont = false;
    skippedBlankGlyphs.clear();
    if (clearHash && window.location.hash.startsWith('#font=') && window.history && window.history.replaceState) {
      history.replaceState({ view: 'studio' }, '', '#studio');
    }
    if (previewNote) {
      previewNote.textContent = '';
      previewNote.hidden = true;
    }
    setResultStatus('Ready to install', false);
    if (btnShareFont) btnShareFont.hidden = false;
    if (downloadFontLink) {
      downloadFontLink.href = '#';
      downloadFontLink.removeAttribute('download');
      downloadFontLink.textContent = 'Download font (.ttf)';
    }
    if (stepResult) stepResult.hidden = true;
    if (studioProcessingState) studioProcessingState.hidden = true;
    if (studioEmptyState) studioEmptyState.hidden = false;
    if (glyphMatrixDrawer) glyphMatrixDrawer.hidden = true;
    if (previewText) {
      previewText.style.fontFamily = SCRIPTS[currentScript]?.font || "'INKARI', 'Kalam', cursive";
      previewText.value = SCRIPTS[currentScript]?.text || '';
    }
    if (renderMatrix) renderStudioGlyphMatrix();
  }

  function applyDemoFont(scriptKey, announce = true) {
    const demo = DEMO_FONTS[scriptKey];
    if (!demo) return;
    resetCompiledFont(false);
    isDemoFont = true;
    if (studioEmptyState) studioEmptyState.hidden = true;
    if (studioProcessingState) studioProcessingState.hidden = true;
    if (stepResult) stepResult.hidden = false;
    setResultStatus('Sample font', false);
    if (btnShareFont) btnShareFont.hidden = true;
    if (downloadFontLink) {
      downloadFontLink.textContent = 'Download sample (.otf)';
      downloadFontLink.href = demo.file;
      downloadFontLink.setAttribute('download', demo.file);
    }
    if (previewText) {
      previewText.style.fontFamily = demo.font;
      previewText.value = demo.text;
    }
    currentLoadedFontFamily = demo.family;
    renderStudioGlyphMatrix();
    if (announce) {
      showToast(`${SCRIPTS[scriptKey].name} sample font loaded.`);
    }
  }

  function setStudioStage(stage) {
    const isSheet = stage === 'sheet';
    if (stageSheetPanel) {
      stageSheetPanel.classList.toggle('active', isSheet);
      stageSheetPanel.hidden = !isSheet;
    }
    if (stageWorkbenchPanel) {
      stageWorkbenchPanel.classList.toggle('active', !isSheet);
      stageWorkbenchPanel.hidden = isSheet;
    }
    if (tabStageSheet) {
      tabStageSheet.classList.toggle('active', isSheet);
      tabStageSheet.setAttribute('aria-selected', isSheet ? 'true' : 'false');
    }
    if (tabStageWorkbench) {
      tabStageWorkbench.classList.toggle('active', !isSheet);
      tabStageWorkbench.setAttribute('aria-selected', !isSheet ? 'true' : 'false');
    }
  }

  function switchView(viewName, pushHistory = true) {
    const mainNav = $('nav.nav');
    if (viewName === 'studio') {
      document.body.classList.add('in-studio');
      if (mainNav) mainNav.hidden = true;
      if (landingView) {
        landingView.classList.remove('active-view');
        landingView.hidden = true;
      }
      if (studioView) {
        studioView.classList.add('active-view');
        studioView.hidden = false;
      }
      if (navLaunchStudio) {
        navLaunchStudio.hidden = true;
      }
      // If no photo has been selected and font isn't compiled, default to stage 1 (sheet)
      if (!activeSelectedFile && (!stepResult || stepResult.hidden)) {
        setStudioStage('sheet');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (pushHistory && window.location.hash !== '#studio') {
        history.pushState({ view: 'studio' }, '', '#studio');
      }
    } else {
      document.body.classList.remove('in-studio');
      if (mainNav) mainNav.hidden = false;
      if (studioView) {
        studioView.classList.remove('active-view');
        studioView.hidden = true;
      }
      if (landingView) {
        landingView.classList.add('active-view');
        landingView.hidden = false;
      }
      if (navLaunchStudio) {
        navLaunchStudio.hidden = false;
        navLaunchStudio.innerHTML = `
          <span>Launch Studio</span>
          <svg class="btn-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        `;
      }
      if (pushHistory && window.location.hash) {
        history.pushState({ view: 'landing' }, '', window.location.pathname + window.location.search);
      }
    }
  }

  function updateCompileButtonState() {
    if (!btnCompile) return;
    const hasPhoto = Boolean(activeSelectedFile || (fileInput && fileInput.files && fileInput.files.length > 0));
    const hasConsent = legalCheckbox ? legalCheckbox.checked : true;
    btnCompile.disabled = !hasPhoto || !hasConsent;

    if (compileConsentWarning) {
      compileConsentWarning.hidden = !hasPhoto || hasConsent;
    }
  }

  function handleFileSelected(file) {
    if (!file) return;
    if (!file.type.match(/^image\/(jpeg|png|heic|heif)$/i) && !file.name.match(/\.(jpg|jpeg|png|heic|heif)$/i)) {
      alert("Invalid format: Please upload a JPG, PNG, or HEIC/HEIF photo of the guideline sheet.");
      return;
    }

    resetCompiledFont();
    activeSelectedFile = file;
    // Allow re-picking the same filename (e.g. after retaking/overwriting a photo) to fire change.
    if (fileInput) fileInput.value = '';
    if (previewImg.src && previewImg.src.startsWith('blob:')) {
      URL.revokeObjectURL(previewImg.src);
    }
    const url = URL.createObjectURL(file);
    previewImg.style.display = 'block';
    const oldHeicNotice = $('#heic-preview-notice');
    if (oldHeicNotice) oldHeicNotice.remove();

    previewImg.onerror = () => {
      // Graceful fallback for HEIC/HEIF files which browsers cannot render natively
      previewImg.style.display = 'none';
      let notice = $('#heic-preview-notice');
      if (!notice) {
        notice = document.createElement('div');
        notice.id = 'heic-preview-notice';
        notice.className = 'heic-preview-notice';
        notice.innerHTML = `
          <div class="heic-badge">
            <span class="icon-square icon-square-sm" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            </span>
            <strong>Apple HEIC photo loaded</strong>
            <span>Browser preview unavailable, but the engine will convert and compile directly.</span>
          </div>
        `;
        previewImg.parentNode.insertBefore(notice, previewImg);
      }
    };

    previewImg.src = url;
    if (fileMetaName) fileMetaName.textContent = file.name;
    if (fileMetaSize) fileMetaSize.textContent = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

    if (dropzoneIdle) dropzoneIdle.hidden = true;
    if (dropzonePreview) dropzonePreview.hidden = false;
    setStudioStage('workbench');
    updateCompileButtonState();
  }

  function clearSelectedPhoto() {
    activeSelectedFile = null;
    lastPipelineError = null;
    if (fileInput) fileInput.value = '';
    if (previewImg.src && previewImg.src.startsWith('blob:')) {
      URL.revokeObjectURL(previewImg.src);
    }
    previewImg.src = '';
    const oldHeicNotice = $('#heic-preview-notice');
    if (oldHeicNotice) oldHeicNotice.remove();
    previewImg.style.display = 'block';
    if (dropzonePreview) dropzonePreview.hidden = true;
    if (dropzoneIdle) dropzoneIdle.hidden = false;
    resetCompiledFont();
    updateCompileButtonState();
  }

  function updateProgressState(percent, stepNum, totalSteps, text) {
    if (monitorPercent) monitorPercent.textContent = `${percent}%`;
    if (monitorStepBadge) monitorStepBadge.textContent = `Step ${stepNum} of ${totalSteps}`;
    if (progressText) progressText.textContent = text;
    if (monitorProgressFill) monitorProgressFill.style.width = `${percent}%`;
    if (monitorProgressbar) monitorProgressbar.setAttribute('aria-valuenow', percent);
  }

  function getApiBase() {
    if (window.location.protocol === 'file:') return 'http://127.0.0.1:8787';
    return '';
  }

  async function publishCurrentFont() {
    if (remoteShareId) return remoteShareId;
    if (publishInFlightPromise) return publishInFlightPromise;
    if (!activeFontBytes || !activeFontBytes.byteLength) {
      throw new Error('Compile a font first to generate a share link.');
    }
    const myGen = compileGeneration;
    const bodyBytes = activeFontBytes;
    const fmt = activeFontFormat;
    const promise = (async () => {
      const res = await fetch(`${getApiBase()}/api/fonts`, {
        method: 'POST',
        headers: { 'Content-Type': fmt === 'otf' ? 'font/otf' : 'font/ttf' },
        body: bodyBytes,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Could not publish shared link (HTTP ${res.status}).`);
      }
      const data = await res.json();
      if (myGen === compileGeneration) {
        remoteShareId = data.id;
        activeUploadId = data.id;
        if (window.history && window.history.replaceState) {
          history.replaceState({ view: 'studio', font: data.id }, '', `#font=${data.id}`);
        }
      }
      return data.id;
    })();
    publishInFlightPromise = promise;
    try {
      return await promise;
    } finally {
      if (publishInFlightPromise === promise) publishInFlightPromise = null;
    }
  }

  async function loadStudioFontFromSource(family, source, failureMessage = null, expectedGen = compileGeneration) {
    try {
      const face = new FontFace(family, source);
      await face.load();
      if (expectedGen !== compileGeneration) return false;
      if (currentLoadedFontFace && document.fonts && typeof document.fonts.delete === 'function') {
        document.fonts.delete(currentLoadedFontFace);
      }
      document.fonts.add(face);
      currentLoadedFontFace = face;
      currentLoadedFontFamily = family;
      const fallbackFont = SCRIPTS[currentScript]?.font || "'INKARI Bangla', 'Tiro Bangla', serif";
      if (previewText) previewText.style.fontFamily = `"${family}", ${fallbackFont}`;
      applyStudioSize();
      return true;
    } catch (err) {
      if (expectedGen !== compileGeneration) return false;
      if (previewNote) {
        const msg = failureMessage || 'Webfont preview could not load inline, but your font file is ready to download below.';
        previewNote.textContent = !previewNote.hidden && previewNote.textContent.trim()
          ? `${previewNote.textContent.trim()} ${msg}`
          : msg;
        previewNote.hidden = false;
      }
      return false;
    }
  }

  async function loadStudioFont(id, expectedGen = compileGeneration) {
    const apiBase = getApiBase();
    return loadStudioFontFromSource(
      `INKARI-${id}`,
      `url(${apiBase}/download-font/${id}?inline=true)`,
      'This shared font could not be loaded. It may have passed its 30-day retention window.',
      expectedGen
    );
  }

  function applyStudioSize() {
    if (previewText && previewSize) {
      previewText.style.fontSize = `${previewSize.value}px`;
      if (studioSizeVal) studioSizeVal.textContent = `${previewSize.value}px`;
    }
  }

  // --- 5. Wire Event Handlers ---
  // Script selection tabs (Specimen)
  scriptTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => setScript(btn.dataset.k));
  });

  // Card 1 Language sheet selection pills
  sheetScriptPills.forEach((pill) => {
    pill.addEventListener('click', () => setScript(pill.dataset.script));
  });

  // Card 2 Workbench Language selection pills
  workbenchScriptPills.forEach((pill) => {
    pill.addEventListener('click', () => setScript(pill.dataset.script));
  });

  // Guideline Sheet Lightbox Modal Controls
  function openSheetModal() {
    if (!sheetLightboxModal) return;
    if (typeof sheetLightboxModal.showModal === 'function') {
      sheetLightboxModal.showModal();
    } else {
      sheetLightboxModal.setAttribute('open', '');
    }
  }

  function closeSheetModal() {
    if (!sheetLightboxModal) return;
    if (typeof sheetLightboxModal.close === 'function') {
      sheetLightboxModal.close();
    } else {
      sheetLightboxModal.removeAttribute('open');
    }
  }

  if (sheetPreviewShowcase) {
    sheetPreviewShowcase.addEventListener('click', openSheetModal);
    sheetPreviewShowcase.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSheetModal();
      }
    });
  }

  if (sheetZoomHintBtn) sheetZoomHintBtn.addEventListener('click', openSheetModal);

  if (btnCloseSheetModal) btnCloseSheetModal.addEventListener('click', closeSheetModal);
  if (sheetModalBackdrop) sheetModalBackdrop.addEventListener('click', closeSheetModal);

  // Privacy Policy Modal Controls
  function openPrivacyModal() {
    if (!privacyModal) return;
    privacyModal.hidden = false;
    privacyModal.classList.add('visible');
    privacyModal.setAttribute('aria-hidden', 'false');
  }

  function closePrivacyModal() {
    if (!privacyModal) return;
    privacyModal.classList.remove('visible');
    privacyModal.hidden = true;
    privacyModal.setAttribute('aria-hidden', 'true');
  }

  if (navPrivacyBtn) navPrivacyBtn.addEventListener('click', openPrivacyModal);
  if (footerPrivacyBtn) footerPrivacyBtn.addEventListener('click', openPrivacyModal);
  if (closePrivacyBtn) closePrivacyBtn.addEventListener('click', closePrivacyModal);
  if (btnModalUnderstand) btnModalUnderstand.addEventListener('click', closePrivacyModal);
  if (privacyModal) {
    privacyModal.addEventListener('click', (e) => {
      if (e.target === privacyModal) closePrivacyModal();
    });
  }

  // Feedback Modal Controls & Submission
  function openFeedbackModal(presetCategory = null, errorMsg = null) {
    if (!feedbackModal) return;
    if (presetCategory && feedbackCategory) {
      feedbackCategory.value = presetCategory;
    }
    if (errorMsg) {
      lastPipelineError = errorMsg;
    }

    if (feedbackContextGroup) {
      feedbackContextGroup.hidden = false;
      if (feedbackDiagScript) {
        feedbackDiagScript.textContent = `Script: ${SCRIPTS[currentScript]?.name || currentScript}`;
      }
      if (feedbackDiagUpload) {
        if (activeUploadId) {
          feedbackDiagUpload.textContent = `Upload ID: ${activeUploadId}`;
          feedbackDiagUpload.hidden = false;
        } else {
          feedbackDiagUpload.hidden = true;
        }
      }
      if (feedbackDiagError) {
        if (lastPipelineError) {
          feedbackDiagError.textContent = `Error: ${lastPipelineError}`;
          feedbackDiagError.hidden = false;
        } else {
          feedbackDiagError.hidden = true;
        }
      }
    }

    feedbackModal.hidden = false;
    feedbackModal.classList.add('visible');
    feedbackModal.setAttribute('aria-hidden', 'false');
    if (feedbackMessage) {
      setTimeout(() => feedbackMessage.focus(), 50);
    }
  }

  function closeFeedbackModal() {
    if (!feedbackModal) return;
    feedbackModal.classList.remove('visible');
    feedbackModal.hidden = true;
    feedbackModal.setAttribute('aria-hidden', 'true');
  }

  if (navFeedbackBtn) navFeedbackBtn.addEventListener('click', () => openFeedbackModal());
  if (footerFeedbackBtn) footerFeedbackBtn.addEventListener('click', () => openFeedbackModal());
  if (closeFeedbackBtn) closeFeedbackBtn.addEventListener('click', closeFeedbackModal);
  if (btnCancelFeedback) btnCancelFeedback.addEventListener('click', closeFeedbackModal);
  if (feedbackModal) {
    feedbackModal.addEventListener('click', (e) => {
      if (e.target === feedbackModal) closeFeedbackModal();
    });
  }

  if (feedbackMessage && feedbackCharCount) {
    feedbackMessage.addEventListener('input', () => {
      const len = feedbackMessage.value.length;
      feedbackCharCount.textContent = `${len} / 2000`;
    });
  }

  if (feedbackForm) {
    feedbackForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = feedbackMessage ? feedbackMessage.value.trim() : '';
      if (!message || message.length < 3) {
        showToast('Please enter at least a few words describing your feedback.');
        return;
      }

      const payload = {
        category: feedbackCategory ? feedbackCategory.value : 'general',
        message: message,
        contact: feedbackContact ? feedbackContact.value.trim() || null : null,
        script: currentScript || 'en',
        upload_id: activeUploadId || null,
        error_context: lastPipelineError || null,
      };

      if (btnSubmitFeedback) {
        btnSubmitFeedback.disabled = true;
        btnSubmitFeedback.textContent = 'Submitting...';
      }

      try {
        const res = await fetch(`${getApiBase()}/api/feedback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || `Server error (HTTP ${res.status})`);
        }

        showToast('Thank you! Your feedback has been recorded.');
        feedbackForm.reset();
        if (feedbackCharCount) feedbackCharCount.textContent = '0 / 2000';
        closeFeedbackModal();
      } catch (err) {
        alert(`Could not submit feedback:\n\n${err.message}`);
      } finally {
        if (btnSubmitFeedback) {
          btnSubmitFeedback.disabled = false;
          btnSubmitFeedback.textContent = 'Submit feedback';
        }
      }
    });
  }

  // View navigation
  const brandLink = $('#studio-brand-home');
  if (brandLink) {
    brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      switchView('landing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  const footerBrand = $('.footer-brand');
  if (footerBrand) {
    footerBrand.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  $$('[data-launch-script]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setScript(btn.dataset.launchScript);
      switchView('studio');
    });
  });
  if (navLaunchStudio) navLaunchStudio.addEventListener('click', () => switchView('studio'));
  if (heroEnterStudio) heroEnterStudio.addEventListener('click', () => switchView('studio'));
  if (ctaEnterStudio) ctaEnterStudio.addEventListener('click', () => switchView('studio'));
  const footerLaunchStudio = $('#footer-launch-studio');
  if (footerLaunchStudio) footerLaunchStudio.addEventListener('click', () => switchView('studio'));
  if (studioBackBtn) studioBackBtn.addEventListener('click', () => switchView('landing'));

  // --- Sheet Download Dropdowns (Navbar, Hero, CTA) with Fluid Hover & Touch Support ---
  const sheetDropdowns = $$('.sheet-dropdown');
  const dropdownCloseTimers = new Map();

  function openDropdown(dd) {
    if (dropdownCloseTimers.has(dd)) {
      clearTimeout(dropdownCloseTimers.get(dd));
      dropdownCloseTimers.delete(dd);
    }
    // Close other dropdowns
    sheetDropdowns.forEach((other) => {
      if (other !== dd) closeDropdown(other, true);
    });
    dd.classList.add('is-open');
    const trigger = dd.querySelector('[aria-haspopup="true"]');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }

  function closeDropdown(dd, immediate = false) {
    if (dropdownCloseTimers.has(dd)) {
      clearTimeout(dropdownCloseTimers.get(dd));
      dropdownCloseTimers.delete(dd);
    }
    const doClose = () => {
      dd.classList.remove('is-open');
      const trigger = dd.querySelector('[aria-haspopup="true"]');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    };
    if (immediate) {
      doClose();
    } else {
      const timer = setTimeout(doClose, 160);
      dropdownCloseTimers.set(dd, timer);
    }
  }

  function closeAllSheetDropdowns(immediate = true) {
    sheetDropdowns.forEach((dd) => closeDropdown(dd, immediate));
  }

  sheetDropdowns.forEach((dd) => {
    const trigger = dd.querySelector('[aria-haspopup="true"]');
    const menu = dd.querySelector('.sheet-dropdown-menu');
    if (!trigger || !menu) return;

    // Hover interactions with forgiving debounce bridge
    dd.addEventListener('mouseenter', () => openDropdown(dd));
    dd.addEventListener('mouseleave', () => closeDropdown(dd, false));

    // Focus & click support for keyboard and mobile touch
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = dd.classList.contains('is-open');
      if (isOpen) {
        closeDropdown(dd, true);
      } else {
        openDropdown(dd);
      }
    });

    menu.querySelectorAll('.sheet-dropdown-item').forEach((item) => {
      item.addEventListener('click', () => {
        closeDropdown(dd, true);
        showToast('Guideline sheet download started.');
      });
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.sheet-dropdown')) {
      closeAllSheetDropdowns(true);
    }
  });

  // Stage tabs & navigation controls
  if (tabStageSheet) tabStageSheet.addEventListener('click', () => setStudioStage('sheet'));
  if (tabStageWorkbench) tabStageWorkbench.addEventListener('click', () => setStudioStage('workbench'));
  if (btnProceedToUpload) btnProceedToUpload.addEventListener('click', () => setStudioStage('workbench'));
  if (btnBackToSheet) btnBackToSheet.addEventListener('click', () => setStudioStage('sheet'));
  if (linkReadTerms) linkReadTerms.addEventListener('click', openPrivacyModal);

  async function loadSharedFont(id) {
    if (!id || !UUID_RE.test(id)) {
      showToast('Invalid shared font link.');
      switchView('landing', false);
      return;
    }
    const normId = id.toLowerCase();
    resetCompiledFont(false, false);
    const myGen = compileGeneration;
    activeUploadId = normId;
    remoteShareId = normId;
    activeFontBytes = null;
    activeFontFormat = 'ttf';
    isDemoFont = false;
    switchView('studio', false);
    setStudioStage('workbench');
    if (studioEmptyState) studioEmptyState.hidden = true;
    if (studioProcessingState) studioProcessingState.hidden = true;
    if (stepResult) stepResult.hidden = false;
    setResultStatus('Ready to install', false);
    if (btnShareFont) btnShareFont.hidden = false;
    const apiBase = getApiBase();
    if (downloadFontLink) {
      downloadFontLink.href = `${apiBase}/download-font/${normId}`;
      downloadFontLink.setAttribute('download', `inkari-${normId}.ttf`);
      downloadFontLink.textContent = 'Download font (.ttf)';
    }
    if (previewText) {
      previewText.value = SCRIPTS[currentScript]?.text || SCRIPTS.bn.text;
    }
    const loaded = await loadStudioFont(normId, myGen);
    if (myGen !== compileGeneration) return;
    if (loaded) {
      renderStudioGlyphMatrix();
      showToast('Loaded shared handwriting font in live tester.');
    } else {
      setResultStatus('Font unavailable', true);
    }
  }

  function handleRoute() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#font=')) {
      const fontId = hash.slice(6).trim();
      loadSharedFont(fontId);
      return;
    }
    if (hash === '#studio') {
      switchView('studio', false);
    } else {
      switchView('landing', false);
    }
  }

  window.addEventListener('popstate', handleRoute);

  document.addEventListener('keydown', (e) => {
    if (!e || !e.target) return;
    const modalOpen =
      (privacyModal && !privacyModal.hidden) ||
      (feedbackModal && !feedbackModal.hidden) ||
      (sheetLightboxModal && sheetLightboxModal.hasAttribute('open'));
    if (e.key === 'Escape') {
      const openDropdownEl = Array.from(sheetDropdowns).find((dd) => dd.classList.contains('is-open'));
      if (openDropdownEl) {
        closeAllSheetDropdowns(true);
        return;
      }
      if (privacyModal && !privacyModal.hidden) {
        closePrivacyModal();
        return;
      }
      if (feedbackModal && !feedbackModal.hidden) {
        closeFeedbackModal();
        return;
      }
      if (sheetLightboxModal && sheetLightboxModal.hasAttribute('open')) {
        closeSheetModal();
        return;
      }
    }
    if (e.ctrlKey || e.metaKey || e.altKey || modalOpen) return;
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;
    if (e.key === 's' || e.key === 'S') {
      switchView('studio');
    } else if (e.key === 'Escape') {
      switchView('landing');
    }
  });

  // File Dropzone Handlers
  if (dropzone && fileInput) {
    dropzone.addEventListener('click', (e) => {
      if (e.target.closest('#btn-remove-photo, #btn-change-photo')) return;
      fileInput.click();
    });
    dropzone.addEventListener('keydown', (e) => {
      if (e.target !== dropzone) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        handleFileSelected(files[0]);
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFileSelected(e.target.files[0]);
      }
    });
  }

  if (btnRemovePhoto) {
    btnRemovePhoto.addEventListener('click', (e) => {
      e.stopPropagation();
      clearSelectedPhoto();
    });
  }

  if (btnChangePhoto && fileInput) {
    btnChangePhoto.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });
  }

  if (legalCheckbox) {
    legalCheckbox.addEventListener('change', updateCompileButtonState);
  }

  // Font Compilation Handler (runs locally in Web Worker, zero cold start)
  if (btnCompile) {
    btnCompile.addEventListener('click', async () => {
      const fileToUpload = activeSelectedFile || (fileInput ? fileInput.files[0] : null);
      if (!fileToUpload) {
        alert("Please upload a photo of your guideline sheet first.");
        return;
      }
      if (legalCheckbox && !legalCheckbox.checked) {
        alert("Please confirm the legal consent warranty before continuing.");
        return;
      }

      const myGen = ++compileGeneration;
      btnCompile.disabled = true;
      if (stepProgress) stepProgress.hidden = false;
      if (studioEmptyState) studioEmptyState.hidden = true;
      if (studioProcessingState) studioProcessingState.hidden = false;
      if (stepResult) stepResult.hidden = true;

      try {
        const genData = await compileFontInBrowser(fileToUpload, {
          script: currentScript,
          consent: true,
          onProgress: (p) => {
            if (myGen !== compileGeneration) return;
            updateProgressState(p.percent, p.step, p.total, p.message);
          },
        });
        if (myGen !== compileGeneration) return;

        updateProgressState(100, 5, 5, "Font ready!");
        if (genData.script && genData.script !== currentScript) {
          setScript(genData.script);
        }

        if (activeFontBlobUrl) {
          URL.revokeObjectURL(activeFontBlobUrl);
        }
        activeFontBytes = genData.bytes;
        activeFontFormat = genData.format || 'ttf';
        remoteShareId = null;
        activeUploadId = null;
        lastPipelineError = null;
        isDemoFont = false;
        if (btnShareFont) btnShareFont.hidden = false;
        const blob = new Blob([activeFontBytes], { type: genData.mimeType || 'font/ttf' });
        activeFontBlobUrl = URL.createObjectURL(blob);
        const skipped = Array.isArray(genData.skippedBlank) ? genData.skippedBlank : [];
        skippedBlankGlyphs = new Set(skipped);
        const foundCells = Number.isFinite(genData.glyphCount) ? genData.glyphCount : 0;
        const totalCells = Number.isFinite(genData.totalCells) ? genData.totalCells : foundCells + skipped.length;
        const hasGaps = skipped.length > 0 || (totalCells > 0 && foundCells < totalCells);

        resultRevealTimer = setTimeout(() => {
          resultRevealTimer = null;
          if (myGen !== compileGeneration) return;
          if (stepProgress) stepProgress.hidden = true;
          if (studioProcessingState) studioProcessingState.hidden = true;
          if (stepResult) stepResult.hidden = false;
        }, 200);

        if (downloadFontLink) {
          downloadFontLink.href = activeFontBlobUrl;
          downloadFontLink.setAttribute('download', `inkari-${genData.script}.${activeFontFormat}`);
          downloadFontLink.textContent = `Download font (.${activeFontFormat})`;
        }

        if (previewText) {
          previewText.value = SCRIPTS[currentScript]?.text || SCRIPTS.bn.text;
        }

        const notes = [];
        if (hasGaps) {
          const gapMsg = `I found ${foundCells} of ${totalCells} cells. The font will have gaps. Retake the photo flat, in good light.`;
          setResultStatus(`Found ${foundCells} of ${totalCells} cells`, true);
          notes.push(gapMsg);
        } else {
          setResultStatus('Ready to install', false);
          if (genData.warnings && genData.warnings.length > 0) {
            showToast(`Note: ${genData.warnings[0]}`);
          }
        }
        if (genData.warnings && genData.warnings.length > 0) {
          notes.push(...genData.warnings);
        }
        if (previewNote) {
          if (notes.length > 0) {
            previewNote.textContent = notes.join(' ');
            previewNote.hidden = false;
          } else {
            previewNote.textContent = '';
            previewNote.hidden = true;
          }
        }

        const localFamily = `INKARI-local-${Date.now()}`;
        await loadStudioFontFromSource(localFamily, activeFontBytes, null, myGen);
        if (myGen !== compileGeneration) return;
        renderStudioGlyphMatrix();
      } catch (err) {
        if (myGen !== compileGeneration) return;
        if (stepProgress) stepProgress.hidden = true;
        if (studioProcessingState) studioProcessingState.hidden = true;
        if (studioEmptyState) studioEmptyState.hidden = false;

        lastPipelineError = (err && err.message) || 'Processing failed.';
        const shouldReport = confirm(`Processing notice:\n\n${lastPipelineError}\n\nWould you like to report this issue to help fix it?`);
        if (shouldReport) {
          openFeedbackModal('bug', lastPipelineError);
        }
      } finally {
        updateCompileButtonState();
      }
    });
  }

  // Specimen preview font size
  if (previewSize) previewSize.addEventListener('input', applyStudioSize);

  // CSS snippet copy button (publishes compact font to Workers KV on demand for external URLs)
  if (btnCopyCss) {
    btnCopyCss.addEventListener('click', async () => {
      let id = remoteShareId || activeUploadId;
      if (!id && activeFontBytes) {
        try {
          btnCopyCss.disabled = true;
          showToast('Publishing shareable webfont URL...');
          id = await publishCurrentFont();
        } catch (err) {
          showToast(err.message || 'Could not publish font URL.');
          return;
        } finally {
          btnCopyCss.disabled = false;
        }
      }
      const family = currentLoadedFontFamily || (id ? `INKARI-${id}` : 'INKARI-Personal');
      const demo = isDemoFont ? DEMO_FONTS[currentScript] : null;
      const fmtHint = (demo ? 'otf' : activeFontFormat) === 'otf' ? 'opentype' : 'truetype';
      const fontUrl = demo
        ? `${window.location.origin}/${demo.file}`
        : id
          ? `${window.location.origin}/download-font/${id}`
          : '';
      if (!fontUrl) {
        showToast('Compile or share a font first to get a @font-face URL.');
        return;
      }
      const fallback = (SCRIPTS[currentScript]?.font || "'Tiro Bangla', serif").replace(/^'INKARI[^']*',\s*/, '');
      const snippet = `/* INKARI Handwriting Web Font */\n@font-face {\n  font-family: "${family}";\n  src: url("${fontUrl}") format("${fmtHint}");\n  font-display: swap;\n}\n\nbody, .handwriting {\n  font-family: "${family}", ${fallback};\n}`;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(snippet).then(() => {
          showToast('@font-face CSS snippet copied!');
        }).catch(() => {
          prompt('Copy @font-face CSS snippet:', snippet);
        });
      } else {
        prompt('Copy @font-face CSS snippet:', snippet);
      }
    });
  }

  // Share link copy button (uploads only compiled ~16 KB font to Workers KV when clicked)
  if (btnShareFont) {
    btnShareFont.addEventListener('click', async () => {
      if (!remoteShareId && !activeFontBytes) {
        showToast('Compile a font first to generate a share link.');
        return;
      }
      try {
        btnShareFont.disabled = true;
        const id = remoteShareId || (await publishCurrentFont());
        const shareUrl = `${window.location.origin}${window.location.pathname}#font=${id}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(shareUrl);
            showToast('Shareable font link copied (stored 30 days).');
          } catch {
            prompt('Copy share link:', shareUrl);
          }
        } else {
          prompt('Copy share link:', shareUrl);
        }
      } catch (err) {
        showToast(err.message || 'Could not create share link.');
      } finally {
        btnShareFont.disabled = false;
      }
    });
  }

  // Drawer toggle for matrix
  if (btnToggleMatrix && glyphMatrixDrawer) {
    btnToggleMatrix.addEventListener('click', () => {
      glyphMatrixDrawer.hidden = !glyphMatrixDrawer.hidden;
      if (!glyphMatrixDrawer.hidden && glyphGrid && glyphGrid.children.length === 0) {
        renderStudioGlyphMatrix();
      }
    });
  }

  // Demo font loader
  if (studioLoadDemoBtn) {
    studioLoadDemoBtn.addEventListener('click', () => {
      if (!DEMO_FONTS[currentScript]) {
        showToast(`Sample preview is available for English, Bengali, and Hindi. Upload a filled ${SCRIPTS[currentScript].name} sheet to preview.`);
        return;
      }
      applyDemoFont(currentScript, true);
    });
  }

  // --- 5b. Editorial Landing Hover / Tap Artifacts ---
  function initLandingArtifacts() {
    const stage = $('#artifact-stage');
    const triggers = $$('.artifact-trigger');
    if (!stage || triggers.length === 0) return;

    const cards = new Map();
    stage.querySelectorAll('[data-artifact-card]').forEach((card) => {
      cards.set(card.dataset.artifactCard, card);
    });

    let activeTrigger = null;

    function positionStage(trigger) {
      const rect = trigger.getBoundingClientRect();
      const stageW = stage.offsetWidth || 268;
      const stageH = stage.offsetHeight || 140;
      const pad = 16;

      let left = rect.left + rect.width / 2 - stageW / 2;
      left = Math.max(pad, Math.min(left, window.innerWidth - stageW - pad));

      // Place above trigger when room allows; otherwise place cleanly below.
      let top = rect.top - stageH - 12;
      if (top < pad) {
        top = Math.min(rect.bottom + 12, window.innerHeight - stageH - pad);
      }
      stage.style.left = `${Math.round(left)}px`;
      stage.style.top = `${Math.round(Math.max(pad, top))}px`;
    }

    function showArtifact(trigger) {
      const key = trigger.dataset.artifact;
      const card = cards.get(key);
      if (!card) return;

      cards.forEach((c) => { c.hidden = (c !== card); });
      triggers.forEach((t) => t.classList.toggle('is-active', t === trigger));
      activeTrigger = trigger;

      stage.hidden = false;
      stage.setAttribute('aria-hidden', 'false');
      positionStage(trigger);
      requestAnimationFrame(() => stage.classList.add('is-visible'));
    }

    function hideArtifact() {
      activeTrigger = null;
      triggers.forEach((t) => t.classList.remove('is-active'));
      stage.classList.remove('is-visible');
      stage.setAttribute('aria-hidden', 'true');
      stage.hidden = true;
    }

    triggers.forEach((trigger) => {
      trigger.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') showArtifact(trigger);
      });
      trigger.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') hideArtifact();
      });
      trigger.addEventListener('focus', () => showArtifact(trigger));
      trigger.addEventListener('blur', hideArtifact);
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeTrigger === trigger) {
          hideArtifact();
        } else {
          showArtifact(trigger);
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (activeTrigger && !e.target.closest('.artifact-trigger')) {
        hideArtifact();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeTrigger) hideArtifact();
    });
    window.addEventListener('resize', () => {
      if (activeTrigger) positionStage(activeTrigger);
    });
    window.addEventListener('scroll', () => {
      if (activeTrigger) positionStage(activeTrigger);
    }, { passive: true });
  }

  // --- 6. Initial Page Boot ---
  function initThemeFavicon() {
    if (typeof window.matchMedia !== 'function') return;
    const templates = Array.from(document.querySelectorAll('link[rel="icon"][media]')).map((el) => ({
      scheme: el.getAttribute('media').includes('dark') ? 'dark' : 'light',
      type: el.getAttribute('type'),
      sizes: el.getAttribute('sizes'),
      href: el.getAttribute('href'),
    }));
    if (!templates.length) return;
    // Recreate matching icon links without media so browsers repaint live on theme switch.
    const apply = (isDark) => {
      const scheme = isDark ? 'dark' : 'light';
      document.querySelectorAll('link[rel~="icon"]').forEach((el) => el.remove());
      for (const spec of templates) {
        if (spec.scheme !== scheme) continue;
        const link = document.createElement('link');
        link.rel = 'icon';
        if (spec.type) link.type = spec.type;
        if (spec.sizes) link.sizes = spec.sizes;
        link.href = spec.href;
        document.head.appendChild(link);
      }
    };
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
    apply(darkQuery.matches);
    if (typeof darkQuery.addEventListener === 'function') {
      darkQuery.addEventListener('change', (e) => apply(e.matches));
    }
  }

  initThemeFavicon();
  initLandingArtifacts();
  setScript('en');
  setStudioStage('sheet');
  updateCompileButtonState();
  handleRoute();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initInkariApp);
} else {
  initInkariApp();
}
