import { dailyIndex } from './studio-calendar.js';

// Audio by Fukujinzuke through Lingua Libre. The number is the original Wikimedia Commons page ID.
export const japaneseWords = [
  ["太鼓", "たいこ", "taiko", "drum, especially a traditional Japanese drum", "taiko.m4a", 203948237],
  ["音", "おと", "oto", "sound", "oto.m4a", 201992580],
  ["音楽", "おんがく", "ongaku", "music", "ongaku.m4a", 202874908],
  ["練習", "れんしゅう", "renshū", "practice", "renshu.m4a", 202869405],
  ["打つ", "うつ", "utsu", "to hit or strike", "utsu.m4a", 202859657],
  ["曲", "きょく", "kyoku", "tune or musical piece", "kyoku.m4a", 202859877],
  ["声", "こえ", "koe", "voice", "koe.m4a", 201992794],
  ["歌", "うた", "uta", "song", "uta.m4a", 201994962],
  ["笛", "ふえ", "fue", "flute or whistle", "fue.m4a", 202869354],
  ["祭り", "まつり", "matsuri", "festival", "matsuri.m4a", 204556612],
  ["手", "て", "te", "hand", "te.m4a", 201096739],
  ["光", "ひかり", "hikari", "light", "hikari.m4a", 201994755],
  ["風", "かぜ", "kaze", "wind", "kaze.m4a", 201991866],
  ["雨", "あめ", "ame", "rain", "ame.m4a", 202874092],
  ["空", "そら", "sora", "sky", "sora.m4a", 201115322],
  ["雲", "くも", "kumo", "cloud", "kumo.m4a", 201992053],
  ["花", "はな", "hana", "flower", "hana.m4a", 202892882],
  ["月", "つき", "tsuki", "moon", "tsuki.m4a", 201111555],
  ["星", "ほし", "hoshi", "star", "hoshi.m4a", 201096771],
  ["森", "もり", "mori", "forest", "mori.m4a", 201992409],
  ["川", "かわ", "kawa", "river", "kawa.m4a", 201096768],
  ["海", "うみ", "umi", "sea", "umi.m4a", 202874435],
  ["木", "き", "ki", "tree or wood", "ki.m4a", 201108483],
  ["火", "ひ", "hi", "fire", "hi.m4a", 201108725],
  ["水", "みず", "mizu", "water", "mizu.m4a", 201096735],
  ["夢", "ゆめ", "yume", "dream", "yume.m4a", 201995561],
  ["力", "ちから", "chikara", "strength", "chikara.m4a", 201993696],
  ["心", "こころ", "kokoro", "heart or mind", "kokoro.m4a", 201115146],
  ["夜", "よる", "yoru", "night", "yoru.m4a", 201096767],
  ["朝", "あさ", "asa", "morning", "asa.m4a", 202873839],
  ["言葉", "ことば", "kotoba", "word or language", "kotoba.m4a", 201993437],
  ["色", "いろ", "iro", "color", "iro.m4a", 202874365],
  ["静か", "しずか", "shizuka", "quiet", "shizuka.m4a", 204558300],
  ["動く", "うごく", "ugoku", "to move", "ugoku.m4a", 202028540],
  ["始める", "はじめる", "hajimeru", "to begin", "hajimeru.m4a", 202632982],
  ["続ける", "つづける", "tsuzukeru", "to continue", "tsuzukeru.m4a", 202027264],
  ["作る", "つくる", "tsukuru", "to make", "tsukuru.m4a", 202022263],
  ["楽しい", "たのしい", "tanoshii", "fun or enjoyable", "tanoshii.m4a", 203351794],
  ["一緒", "いっしょ", "issho", "together", "issho.m4a", 202874226],
  ["今", "いま", "ima", "now", "ima.m4a", 202874278],
].map(([text, reading, romaji, meaning, audio, recording]) => ({ text, reading, romaji, meaning, audio, recording }));

export function japaneseWordOfTheDay(date = new Date()) {
  return japaneseWords[dailyIndex(date, japaneseWords.length)];
}
