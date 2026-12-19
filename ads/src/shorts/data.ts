/**
 * Daily short videos (TikTok, Reels, Shorts): sample data. Generated from
 * data/names.json and the SSA files (US ranks 2016-2025) by a one-off script;
 * meanings are the first sentence of the app's meaning. Don't invent figures.
 */
import type { AdName } from '../names';

export type ShortName = AdName & { phonetic: string };

export const SHORT_NAMES = {
  "theodore": {
    "name": "Theodore",
    "gender": "male",
    "origin": "Greek",
    "rank": 4,
    "meaning": "From the Greek name Theodoros meaning gift of God.",
    "tenYearRanks": [
      83,
      61,
      44,
      36,
      23,
      10,
      10,
      7,
      4,
      4
    ],
    "phonetic": "THEE-oh-dor"
  },
  "margot": {
    "name": "Margot",
    "gender": "female",
    "origin": "French",
    "rank": 102,
    "meaning": "A French pet form of Margaret, from the Greek for 'pearl'.",
    "tenYearRanks": [
      433,
      363,
      358,
      306,
      234,
      194,
      193,
      148,
      127,
      102
    ],
    "phonetic": "MAR-goh"
  },
  "arlo": {
    "name": "Arlo",
    "gender": "neutral",
    "origin": "English",
    "rank": 148,
    "meaning": "Arlo is a name with debated origins, possibly derived from the Old English 'eorl' meaning 'warrior' or 'nobleman,' or from a place name in Ireland mentioned in Edmund Spenser's poem 'The Faerie Queene.'",
    "tenYearRanks": [
      349,
      316,
      277,
      271,
      220,
      190,
      169,
      158,
      146,
      148
    ],
    "phonetic": "AR-loh"
  },
  "eloise": {
    "name": "Eloise",
    "gender": "female",
    "origin": "French",
    "rank": 49,
    "meaning": "From the Old French Héloïse, probably from the Germanic Helewidis, from 'heil' (healthy, whole) and 'wid' (wide).",
    "tenYearRanks": [
      208,
      190,
      166,
      149,
      137,
      109,
      86,
      81,
      64,
      49
    ],
    "phonetic": "EL-oh-eez"
  },
  "silas": {
    "name": "Silas",
    "gender": "male",
    "origin": "Latin",
    "rank": 71,
    "meaning": "Silas is a name with dual possible origins: it may be a Latin form of Silvanus, the Roman god of forests, meaning 'of the forest,' or a short form of the Greek Silvanos.",
    "tenYearRanks": [
      119,
      120,
      110,
      105,
      100,
      91,
      88,
      81,
      81,
      71
    ],
    "phonetic": "SY-lus"
  },
  "juniper": {
    "name": "Juniper",
    "gender": "female",
    "origin": "Latin",
    "rank": 100,
    "meaning": "Juniper comes from the Latin 'juniperus,' the name of the evergreen shrub known for its aromatic berries and its use in herbal medicine and spiritual purification rituals across many cultures.",
    "tenYearRanks": [
      349,
      310,
      281,
      193,
      171,
      137,
      113,
      113,
      111,
      100
    ],
    "phonetic": "JOO-nih-per"
  },
  "saoirse": {
    "name": "Saoirse",
    "gender": "female",
    "origin": "Irish",
    "rank": 1086,
    "meaning": "From the Irish word meaning 'freedom' or 'liberty,' this name emerged in early 20th-century Ireland as a symbol of the Irish independence movement.",
    "tenYearRanks": [
      970,
      962,
      821,
      819,
      735,
      812,
      898,
      959,
      1031,
      1086
    ],
    "phonetic": "SUR-sha"
  },
  "niamh": {
    "name": "Niamh",
    "gender": "female",
    "origin": "Irish",
    "rank": 0,
    "meaning": "An Irish name meaning bright or radiant, borne by the goddess Niamh of the Golden Hair in Irish legend.",
    "tenYearRanks": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    ],
    "phonetic": "NEEV"
  },
  "caoimhe": {
    "name": "Caoimhe",
    "gender": "female",
    "origin": "Irish",
    "rank": 0,
    "meaning": "From the Irish 'caomh', meaning gentle, beautiful or precious.",
    "tenYearRanks": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    ],
    "phonetic": "KEE-vah"
  },
  "siobhan": {
    "name": "Siobhan",
    "gender": "female",
    "origin": "Irish",
    "rank": 1968,
    "meaning": "The Irish Gaelic equivalent of Joan or Jane, ultimately derived from the Hebrew Yochanan, meaning 'God is gracious.'",
    "tenYearRanks": [
      2860,
      3342,
      3011,
      2902,
      2513,
      1964,
      2207,
      1942,
      1902,
      1968
    ],
    "phonetic": "shih-VAWN"
  },
  "aoife": {
    "name": "Aoife",
    "gender": "female",
    "origin": "Irish",
    "rank": 1987,
    "meaning": "Aoife is a beautiful and ancient Irish name meaning 'beautiful,' 'radiant,' or 'joyful,' derived from the Old Irish word 'aoibh' meaning beauty or pleasure.",
    "tenYearRanks": [
      1930,
      1875,
      1746,
      1986,
      1817,
      1861,
      1783,
      2101,
      2123,
      1987
    ],
    "phonetic": "EE-fah"
  },
  "hazel": {
    "name": "Hazel",
    "gender": "female",
    "origin": "English",
    "rank": 21,
    "meaning": "From the hazel tree and the greenish-brown eye color.",
    "tenYearRanks": [
      52,
      43,
      42,
      33,
      31,
      28,
      27,
      18,
      19,
      21
    ],
    "phonetic": "HAY-zul"
  },
  "ivy": {
    "name": "Ivy",
    "gender": "female",
    "origin": "English",
    "rank": 39,
    "meaning": "From the climbing evergreen plant, symbolizing fidelity and eternity.",
    "tenYearRanks": [
      112,
      108,
      86,
      68,
      57,
      49,
      41,
      38,
      36,
      39
    ],
    "phonetic": "EYE-vee"
  },
  "clara": {
    "name": "Clara",
    "gender": "female",
    "origin": "Latin",
    "rank": 63,
    "meaning": "From the Latin 'clarus', meaning 'clear', 'bright' or 'famous'.",
    "tenYearRanks": [
      100,
      95,
      103,
      95,
      103,
      101,
      110,
      98,
      78,
      63
    ],
    "phonetic": "KLAIR-ah"
  },
  "isla": {
    "name": "Isla",
    "gender": "female",
    "origin": "Scottish",
    "rank": 28,
    "meaning": "From the Scottish island of Islay and the River Isla.",
    "tenYearRanks": [
      127,
      103,
      82,
      57,
      44,
      34,
      36,
      33,
      35,
      28
    ],
    "phonetic": "EYE-lah"
  },
  "henry": {
    "name": "Henry",
    "gender": "male",
    "origin": "English",
    "rank": 5,
    "meaning": "From the Germanic name Heinrich meaning ruler of the home.",
    "tenYearRanks": [
      22,
      19,
      16,
      13,
      9,
      9,
      7,
      8,
      6,
      5
    ],
    "phonetic": "HEN-ree"
  },
  "miles": {
    "name": "Miles",
    "gender": "male",
    "origin": "Latin",
    "rank": 44,
    "meaning": "Of uncertain origin: possibly from the Latin 'miles' ('soldier') or from the Germanic Milo, perhaps meaning 'gracious' or 'merciful'.",
    "tenYearRanks": [
      105,
      110,
      98,
      75,
      59,
      55,
      56,
      43,
      37,
      44
    ],
    "phonetic": "MYLZ"
  },
  "elliott": {
    "name": "Elliott",
    "gender": "neutral",
    "origin": "French",
    "rank": 160,
    "meaning": "A surname that comes, through Old French, from a medieval form of Elijah, meaning 'my God is Yahweh'.",
    "tenYearRanks": [
      192,
      160,
      168,
      161,
      158,
      169,
      168,
      168,
      163,
      160
    ],
    "phonetic": "EH-lee-ut"
  }
} as const satisfies Record<string, ShortName>;
