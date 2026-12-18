/**
 * The azkar texts, from Hisn al-Muslim (Fortress of the Muslim), limited to well-authenticated
 * narrations. Each has how many times to say it, its source, and a short meaning in English.
 * Morning and evening share most azkar; `m` / `e` hold the wording that differs.
 */
import type { AzkarSet, PrayerKey } from './islam';

export interface Zikr {
  id: string;
  ar: string;
  /** Short meaning in English (not a word-for-word translation of the Quran). */
  en: string;
  count: number;
  source: string;
  /** Why it's said (a virtue from the hadith), shown small. */
  virtue?: string;
  /** Quran (shown with the basmala style) vs. dua. */
  quran?: boolean;
  /** After-prayer azkar said only after these prayers (left out after the others). */
  only?: PrayerKey[];
}

const BASMALA = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
const KURSI =
  'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ';
const IKHLAS = 'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ';
const FALAQ = 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ';
const NAS = 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ';
const TAHLIL = 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ';
const BAQARAH_END =
  'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ ۝ لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ';

const B = (s: string) => `${BASMALA}\n${s}`;
const TAHLIL_HAYY = 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، يُحْيِي وَيُمِيتُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ';
/** Waking up (wording as at-Tirmidhi / Ibn Majah). */
const WAKE_TAHLIL =
  'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفِرْ لِي';
/** Waking in the night (al-Bukhari 1154). */
const TAARRA =
  'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، الْحَمْدُ لِلَّهِ، وَسُبْحَانَ اللَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ، اللَّهُمَّ اغْفِرْ لِي';

/** Morning (m) and evening (e) azkar, in the order you read them; `m` / `e` hold the wording that differs. */
function morningEvening(when: 'm' | 'e'): Zikr[] {
  const m = when === 'm';
  const z: Record<string, Zikr> = {
    kursi: { id: 'kursi', ar: KURSI, en: 'Ayat al-Kursi (al-Baqarah 2:255).', count: 1, source: 'An-Nasa’i, al-Hakim', virtue: m ? 'Protection until the evening.' : 'Protection until the morning.', quran: true },
    ikhlas: { id: 'ikhlas', ar: B(IKHLAS), en: 'Surat al-Ikhlas.', count: 3, source: 'Abu Dawud, at-Tirmidhi', virtue: 'With al-Falaq and an-Nas, three times: they will suffice you against everything.', quran: true },
    falaq: { id: 'falaq', ar: B(FALAQ), en: 'Surat al-Falaq.', count: 3, source: 'Abu Dawud, at-Tirmidhi', quran: true },
    nas: { id: 'nas', ar: B(NAS), en: 'Surat an-Nas.', count: 3, source: 'Abu Dawud, at-Tirmidhi', quran: true },
    mulk: {
      id: 'mulk',
      ar: m
        ? 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ'
        : 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',
      en: m
        ? 'We have reached the morning and the dominion belongs to Allah… I ask You for the good of this day and what follows it, and seek refuge from its evil, from laziness and the misery of old age, and from punishment in the Fire and the grave.'
        : 'We have reached the evening and the dominion belongs to Allah… I ask You for the good of this night and what follows it, and seek refuge from its evil, from laziness and the misery of old age, and from punishment in the Fire and the grave.',
      count: 1,
      source: 'Muslim',
    },
    bika: {
      id: 'bika',
      ar: m
        ? 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ'
        : 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
      en: m
        ? 'O Allah, by You we enter the morning and the evening, by You we live and die, and to You is the resurrection.'
        : 'O Allah, by You we enter the evening and the morning, by You we live and die, and to You is the final return.',
      count: 1,
      source: 'At-Tirmidhi, Abu Dawud',
    },
    sayyid: {
      id: 'sayyid',
      ar: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ لَكَ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      en: 'The master of seeking forgiveness: You are my Lord, You created me and I am Your servant… I acknowledge Your blessings and my sins, so forgive me, for none forgives sins but You.',
      count: 1,
      source: 'Al-Bukhari',
      virtue: m ? 'Whoever says it in the day with certainty and dies before evening is among the people of Paradise.' : 'Whoever says it at night with certainty and dies before morning is among the people of Paradise.',
    },
    shukr: {
      id: 'shukr',
      ar: m
        ? 'اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ'
        : 'اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ',
      en: `O Allah, whatever blessing I or any of Your creation have this ${m ? 'morning' : 'evening'} is from You alone, without partner; so to You is all praise and all thanks.`,
      count: 1,
      source: 'Abu Dawud, an-Nasa’i',
      virtue: m ? 'You have given thanks for your day.' : 'You have given thanks for your night.',
    },
    hasbi: { id: 'hasbi', ar: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ', en: 'Allah is sufficient for me; there is no god but Him. In Him I trust, and He is Lord of the Mighty Throne.', count: 7, source: 'Abu Dawud', virtue: 'Allah will suffice you in whatever worries you.' },
    afw: {
      id: 'afw',
      ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِي، وَعَنْ يَمِينِي، وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي',
      en: 'O Allah, I ask You for pardon and well-being in this world and the next, in my religion, my worldly life, my family and my wealth. Cover my faults, calm my fears, and guard me from every side.',
      count: 1,
      source: 'Abu Dawud, Ibn Majah',
    },
    bismillah: { id: 'bismillah', ar: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ', en: 'In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.', count: 3, source: 'Abu Dawud, at-Tirmidhi', virtue: 'Nothing will harm you.' },
    radeetu: { id: 'radeetu', ar: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا', en: 'I am pleased with Allah as my Lord, Islam as my religion and Muhammad ﷺ as my Prophet.', count: 3, source: 'Abu Dawud, at-Tirmidhi', virtue: 'Allah has promised to please you on the Day of Judgement.' },
    fitrah: {
      id: 'fitrah',
      ar: 'أَصْبَحْنَا عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ',
      en: 'We have reached the morning upon the natural way of Islam, the word of sincerity, the religion of our Prophet Muhammad ﷺ and the way of our father Ibrahim, upright and Muslim, and he was not of the polytheists.',
      count: 1,
      source: 'Ahmad',
    },
    kalimat: { id: 'kalimat', ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ', en: 'I seek refuge in the perfect words of Allah from the evil of what He has created.', count: 3, source: 'Muslim', virtue: 'Nothing will harm you that night.' },
    subhan: { id: 'subhan', ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', en: 'Glory and praise be to Allah.', count: 100, source: 'Muslim', virtue: 'No one brings anything better on the Day of Judgement, except someone who said the same or more.' },
    adad: { id: 'adad', ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ', en: 'Glory and praise be to Allah, as many as His creation, as much as pleases Him, the weight of His Throne and the ink of His words.', count: 3, source: 'Muslim' },
    tahlil: { id: 'tahlil', ar: TAHLIL, en: 'There is no god but Allah alone, without partner. His is the dominion and the praise, and He is able to do all things. Say it ten times, or a hundred.', count: 10, source: 'An-Nasa’i, Ahmad', virtue: 'Said 100 times a day: like freeing ten slaves, a hundred good deeds written, a hundred sins wiped away, and protection from Shaytan (al-Bukhari, Muslim).' },
    tahlil100: { id: 'tahlil100', ar: TAHLIL, en: 'There is no god but Allah alone, without partner. His is the dominion and the praise, and He is able to do all things.', count: 100, source: 'Al-Bukhari, Muslim', virtue: 'Like freeing ten slaves; a hundred good deeds written, a hundred sins wiped away, and protection from Shaytan.' },
    afini: {
      id: 'afini',
      ar: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ',
      en: 'O Allah, grant me well-being in my body, my hearing and my sight. I seek refuge in You from disbelief, poverty and the punishment of the grave.',
      count: 3,
      source: 'Abu Dawud',
    },
    alim: {
      id: 'alim',
      ar: 'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَىٰ نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَىٰ مُسْلِمٍ',
      en: 'O Allah, Knower of the unseen and the seen, Creator of the heavens and the earth… I seek refuge in You from the evil of myself and of Shaytan, and from wronging myself or another Muslim.',
      count: 1,
      source: 'At-Tirmidhi, Abu Dawud',
    },
    hayy: { id: 'hayy', ar: 'يَا حَيُّ يَا قَيُّومُ، بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ', en: 'O Ever-Living, O Sustainer, by Your mercy I seek help: set right all my affairs and do not leave me to myself even for the blink of an eye.', count: 1, source: 'An-Nasa’i, al-Hakim' },
    ushhiduk: {
      id: 'ushhiduk',
      ar: 'اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَٰهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ',
      en: 'O Allah, this morning I call on You, the bearers of Your Throne, Your angels and all Your creation to witness that You are Allah, there is no god but You alone, without partner, and that Muhammad is Your servant and Messenger.',
      count: 4,
      source: 'Abu Dawud',
      virtue: 'Whoever says it four times, Allah frees them from the Fire.',
    },
    ajz: {
      id: 'ajz',
      ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْعَجْزِ وَالْكَسَلِ، وَالْجُبْنِ وَالْهَرَمِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَالْمَأْثَمِ وَالْمَغْرَمِ',
      en: 'O Allah, I seek refuge in You from incapacity and laziness, cowardice and old age, from the trials of life and death, and from the punishment of the grave, sin and debt.',
      count: 1,
      source: 'Al-Bukhari',
    },
    hamm: {
      id: 'hamm',
      ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ',
      en: 'O Allah, I seek refuge in You from worry and grief, incapacity and laziness, miserliness and cowardice, the burden of debt and being overpowered by men.',
      count: 1,
      source: 'Al-Bukhari (6369)',
    },
    istighfar: { id: 'istighfar', ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', en: 'I seek Allah’s forgiveness and repent to Him.', count: 100, source: 'Muslim', virtue: '“My heart gets clouded, and I seek Allah’s forgiveness a hundred times a day.”' },
    salawat: { id: 'salawat', ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ', en: 'O Allah, send prayers, peace and blessings upon our Prophet Muhammad.', count: 10, source: 'At-Tabarani', virtue: 'Whoever sends prayers on me ten times in the morning and ten in the evening will have my intercession on the Day of Judgement.' },
  };
  const order = m
    ? ['kursi', 'ikhlas', 'falaq', 'nas', 'mulk', 'bika', 'sayyid', 'shukr', 'hasbi', 'afw', 'bismillah', 'radeetu', 'fitrah', 'subhan', 'tahlil', 'adad', 'afini', 'alim', 'hayy', 'ushhiduk', 'ajz', 'hamm', 'istighfar', 'salawat']
    : ['kursi', 'ikhlas', 'falaq', 'nas', 'mulk', 'bika', 'sayyid', 'shukr', 'hasbi', 'afw', 'bismillah', 'radeetu', 'kalimat', 'subhan', 'adad', 'tahlil', 'tahlil100', 'afini', 'alim', 'hayy', 'ajz', 'hamm', 'istighfar', 'salawat'];
  return order.map((k) => z[k]);
}

const WAKEUP: Zikr[] = [
  { id: 'wake1', ar: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ', en: 'Praise be to Allah who gave us life after causing us to die, and to Him is the resurrection.', count: 1, source: 'Al-Bukhari' },
  { id: 'wake3', ar: WAKE_TAHLIL, en: 'There is no god but Allah alone… Glory be to Allah, praise be to Allah, there is no god but Allah, Allah is the Greatest, and there is no power or might except with Allah, the Most High, the Most Great. My Lord, forgive me.', count: 1, source: 'Al-Bukhari, at-Tirmidhi', virtue: 'Whoever wakes at night and says it, then asks forgiveness or makes dua, is answered; if they make wudu and pray, the prayer is accepted.' },
  { id: 'wake2', ar: 'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ', en: 'Praise be to Allah who restored my body to health, returned my soul to me and allowed me to remember Him.', count: 1, source: 'At-Tirmidhi' },
];

const AFTER_PRAYER: Zikr[] = [
  { id: 'p1', ar: 'أَسْتَغْفِرُ اللَّهَ', en: 'I seek Allah’s forgiveness.', count: 3, source: 'Muslim' },
  { id: 'p2', ar: 'اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ', en: 'O Allah, You are Peace and from You is peace. Blessed are You, O Owner of majesty and honour.', count: 1, source: 'Muslim' },
  {
    id: 'p3',
    ar: 'اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
    en: 'O Allah, none can withhold what You give or give what You withhold, and no one’s wealth avails them against You.',
    count: 1,
    source: 'Al-Bukhari, Muslim',
  },
  {
    id: 'p4',
    ar: `${TAHLIL}، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ، وَلَا نَعْبُدُ إِلَّا إِيَّاهُ، لَهُ النِّعْمَةُ وَلَهُ الْفَضْلُ وَلَهُ الثَّنَاءُ الْحَسَنُ، لَا إِلَٰهَ إِلَّا اللَّهُ مُخْلِصِينَ لَهُ الدِّينَ وَلَوْ كَرِهَ الْكَافِرُونَ`,
    en: 'There is no god but Allah alone… there is no power or might except with Allah. We worship none but Him; His are the blessings, the favour and the good praise.',
    count: 1,
    source: 'Muslim',
  },
  { id: 'p5', ar: 'سُبْحَانَ اللَّهِ', en: 'Glory be to Allah.', count: 33, source: 'Muslim' },
  { id: 'p6', ar: 'الْحَمْدُ لِلَّهِ', en: 'Praise be to Allah.', count: 33, source: 'Muslim' },
  { id: 'p7', ar: 'اللَّهُ أَكْبَرُ', en: 'Allah is the Greatest.', count: 33, source: 'Muslim' },
  { id: 'p8', ar: TAHLIL, en: 'Completing the hundred: there is no god but Allah alone…', count: 1, source: 'Muslim', virtue: 'Sins are forgiven even if they are like the foam of the sea.' },
  { id: 'p9', ar: KURSI, en: 'Ayat al-Kursi (al-Baqarah 2:255).', count: 1, source: 'An-Nasa’i', virtue: 'Nothing stands between the one who reads it after every prayer and Paradise except death.', quran: true },
  { id: 'p10', ar: B(IKHLAS), en: 'Surat al-Ikhlas.', count: 1, source: 'Abu Dawud, at-Tirmidhi', quran: true },
  { id: 'p11', ar: B(FALAQ), en: 'Surat al-Falaq.', count: 1, source: 'Abu Dawud, at-Tirmidhi', quran: true },
  { id: 'p12', ar: B(NAS), en: 'Surat an-Nas.', count: 1, source: 'Abu Dawud, at-Tirmidhi', quran: true },
  { id: 'p13', ar: TAHLIL_HAYY, en: 'After Fajr and Maghrib: there is no god but Allah alone… He gives life and causes death, and He is able to do all things.', count: 10, source: 'At-Tirmidhi, Ahmad', only: ['fajr', 'maghrib'] },
  { id: 'p14', ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', en: 'Once after Fajr: O Allah, I ask You for beneficial knowledge, good provision and accepted deeds.', count: 1, source: 'Ibn Majah', only: ['fajr'] },
];

const SLEEP: Zikr[] = [
  { id: 's1', ar: KURSI, en: 'Ayat al-Kursi (al-Baqarah 2:255). Read it with al-Ikhlas and the two Muʿawwidhat, blow into your hands and wipe your face, head and as much of your body as you can.', count: 3, source: 'Al-Bukhari', virtue: 'A guardian from Allah stays with you, and no devil comes near you until morning.', quran: true },
  { id: 's2', ar: B(IKHLAS), en: 'Al-Ikhlas: cup your hands, blow into them, recite the three surahs and wipe over as much of your body as you can, starting with your head and face.', count: 3, source: 'Al-Bukhari', quran: true },
  { id: 's3', ar: B(FALAQ), en: 'Al-Falaq, the same way.', count: 3, source: 'Al-Bukhari', quran: true },
  { id: 's4', ar: B(NAS), en: 'An-Nas, the same way.', count: 3, source: 'Al-Bukhari', quran: true },
  { id: 's5', ar: BAQARAH_END, en: 'The last two verses of al-Baqarah (2:285–286).', count: 1, source: 'Al-Bukhari, Muslim', virtue: 'They will suffice you for the night.', quran: true },
  {
    id: 's6',
    ar: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ',
    en: 'In Your name, my Lord, I lie down and by You I rise. If You take my soul, have mercy on it; if You return it, protect it as You protect Your righteous servants.',
    count: 1,
    source: 'Al-Bukhari, Muslim',
  },
  { id: 's7', ar: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ', en: 'O Allah, protect me from Your punishment on the day You resurrect Your servants.', count: 3, source: 'Abu Dawud, at-Tirmidhi' },
  { id: 's8', ar: 'سُبْحَانَ اللَّهِ', en: 'Glory be to Allah.', count: 33, source: 'Al-Bukhari, Muslim' },
  { id: 's9', ar: 'الْحَمْدُ لِلَّهِ', en: 'Praise be to Allah.', count: 33, source: 'Al-Bukhari, Muslim' },
  { id: 's10', ar: 'اللَّهُ أَكْبَرُ', en: 'Allah is the Greatest.', count: 34, source: 'Al-Bukhari, Muslim', virtue: 'Better for you than a servant (said to Fatimah and Ali).' },
  {
    id: 's11',
    ar: 'اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ',
    en: 'After lying on your right side: O Allah, I submit myself to You, entrust my affairs to You, turn my face to You and rely on You, in hope and fear of You. There is no refuge from You except in You. I believe in Your Book and Your Prophet.',
    count: 1,
    source: 'Al-Bukhari, Muslim',
    virtue: 'If you die that night, you die upon the fitrah.',
  },
  { id: 's12', ar: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', en: 'In Your name, O Allah, I die and I live.', count: 1, source: 'Al-Bukhari' },
  { id: 's13', ar: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا، وَكَفَانَا وَآوَانَا، فَكَمْ مِمَّنْ لَا كَافِيَ لَهُ وَلَا مُؤْوِيَ', en: 'Praise be to Allah who fed us and gave us drink, sufficed us and sheltered us; how many have no one to suffice them or shelter them.', count: 1, source: 'Muslim' },
  { id: 's14', ar: TAARRA, en: 'If you wake in the night: there is no god but Allah alone… Glory be to Allah, praise be to Allah, Allah is the Greatest, there is no power or might except with Allah. O Allah, forgive me.', count: 1, source: 'Al-Bukhari', virtue: 'Then ask forgiveness or make dua and you are answered; if you make wudu and pray, the prayer is accepted.' },
  { id: 's15', ar: 'اللَّهُمَّ خَلَقْتَ نَفْسِي وَأَنْتَ تَوَفَّاهَا، لَكَ مَمَاتُهَا وَمَحْيَاهَا، إِنْ أَحْيَيْتَهَا فَاحْفَظْهَا، وَإِنْ أَمَتَّهَا فَاغْفِرْ لَهَا، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ', en: 'O Allah, You created my soul and You take it; its death and its life are Yours. If You keep it alive, protect it; if You cause it to die, forgive it. O Allah, I ask You for well-being.', count: 1, source: 'Muslim' },
];

/**
 * After Duha. Only one zikr is narrated specifically after Duha: ʿAʾishah said the Prophet ﷺ prayed
 * Duha and then said this a hundred times (al-Adab al-Mufrad 619; chain graded sahih by al-Albani).
 * Some narrations end "at-Tawwab al-Ghafur"; al-Adab al-Mufrad has "at-Tawwab ar-Rahim".
 */
const DUHA: Zikr[] = [
  {
    id: 'd1',
    ar: 'اللَّهُمَّ اغْفِرْ لِي، وَتُبْ عَلَيَّ، إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ',
    en: 'O Allah, forgive me and accept my repentance. You are the Accepter of repentance, the Most Merciful.',
    count: 100,
    source: 'Al-Bukhari (al-Adab al-Mufrad), an-Nasa’i · sahih',
    virtue: 'ʿAʾishah: the Prophet ﷺ prayed Duha, then said this until he had said it a hundred times. It is the only zikr narrated specifically after Duha.',
  },
];

/**
 * After Qiyam and Witr. The night prayer ends with Witr, and what is narrated is at its end: ʿAli's
 * dua at the end of Witr, and "Subhan al-Malik al-Quddus" three times after its salam. Seeking
 * forgiveness before dawn is praised in the Quran (adh-Dhariyat 51:18, Al ʿImran 3:17) and the
 * last third of the night is when Allah asks who will seek His forgiveness (al-Bukhari, Muslim);
 * it has no fixed number.
 * Left out: the ending "Rabb al-mala'ikati war-ruh", found only in ad-Daraqutni, whose
 * authenticity scholars dispute.
 */
const QIYAM: Zikr[] = [
  {
    id: 'q1',
    ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِرِضَاكَ مِنْ سَخَطِكَ، وَبِمُعَافَاتِكَ مِنْ عُقُوبَتِكَ، وَأَعُوذُ بِكَ مِنْكَ، لَا أُحْصِي ثَنَاءً عَلَيْكَ، أَنْتَ كَمَا أَثْنَيْتَ عَلَىٰ نَفْسِكَ',
    en: 'O Allah, I seek refuge in Your pleasure from Your anger, in Your pardon from Your punishment, and in You from You. I cannot count Your praises; You are as You have praised Yourself.',
    count: 1,
    source: 'Abu Dawud, at-Tirmidhi, an-Nasa’i, Ibn Majah · sahih',
    virtue: 'ʿAli: the Prophet ﷺ said it at the end of his Witr. Most scholars explain this as before the salam (in the last sujood or after the tashahhud).',
  },
  {
    id: 'q2',
    ar: 'سُبْحَانَ الْمَلِكِ الْقُدُّوسِ',
    en: 'Glory be to the King, the Most Holy. Raise your voice and draw it out on the third time.',
    count: 3,
    source: 'Abu Dawud, an-Nasa’i · sahih',
    virtue: 'When the Prophet ﷺ gave the salam of Witr, he said it three times, raising his voice on the third (an-Nasa’i).',
  },
  {
    id: 'q3',
    ar: 'أَسْتَغْفِرُ اللَّهَ',
    en: 'I seek Allah’s forgiveness. Before dawn, ask forgiveness as much as you can: there is no fixed number.',
    count: 1,
    source: 'Quran 51:18, 3:17 · al-Bukhari, Muslim',
    virtue: '“And before dawn they would seek forgiveness” (adh-Dhariyat 51:18). In the last third of the night Allah says: who will ask My forgiveness, that I may forgive him?',
  },
];

/** The sets you can read in the app. Morning starts with the wake-up azkar. */
export const AZKAR_TEXTS: Record<Exclude<AzkarSet, 'wakeup'>, Zikr[]> = {
  morning: [...WAKEUP, ...morningEvening('m')],
  evening: morningEvening('e'),
  prayer: AFTER_PRAYER,
  sleep: SLEEP,
  duha: DUHA,
  qiyam: QIYAM,
};
export type ReadableSet = keyof typeof AZKAR_TEXTS;
export const isReadable = (s: string): s is ReadableSet => s in AZKAR_TEXTS;

/** The azkar to read for a set; after a prayer, without the ones meant only for other prayers. */
export function azkarFor(set: ReadableSet, prayer?: PrayerKey | null): Zikr[] {
  const list = AZKAR_TEXTS[set];
  return prayer ? list.filter((z) => !z.only || z.only.includes(prayer)) : list;
}
